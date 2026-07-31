use anyhow::Result;
use axum::{
    extract::{Query, Request, State},
    http::StatusCode,
    middleware::Next,
    response::{IntoResponse, Redirect, Response},
    Extension, Json,
};
use chrono::Utc;
use jsonwebtoken::{decode, encode, Algorithm, DecodingKey, EncodingKey, Header, Validation};
use rand::Rng;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sqlx::Row;
use uuid::Uuid;

use crate::routes::AppState;

// ─── AuthUser — injected by middleware, read by handlers ─────────────────────

#[derive(Clone, Debug)]
pub struct AuthUser {
    pub user_id: String,
    pub email: String,
}

// ─── JWT ─────────────────────────────────────────────────────────────────────

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Claims {
    pub sub: String,
    pub email: String,
    pub exp: i64,
    pub iat: i64,
}

pub fn create_access_token(user_id: &str, email: &str, secret: &str) -> Result<String> {
    let now = Utc::now().timestamp();
    let claims = Claims {
        sub: user_id.to_string(),
        email: email.to_string(),
        iat: now,
        exp: now + 3600, // 1 hour
    };
    Ok(encode(
        &Header::default(),
        &claims,
        &EncodingKey::from_secret(secret.as_bytes()),
    )?)
}

pub fn verify_access_token(token: &str, secret: &str) -> Result<Claims> {
    let data = decode::<Claims>(
        token,
        &DecodingKey::from_secret(secret.as_bytes()),
        &Validation::new(Algorithm::HS256),
    )?;
    Ok(data.claims)
}

fn generate_opaque_token(len: usize) -> String {
    rand::thread_rng()
        .sample_iter(&rand::distributions::Alphanumeric)
        .take(len)
        .map(char::from)
        .collect()
}

// ─── Auth Middleware ──────────────────────────────────────────────────────────

pub async fn auth_middleware(
    State(state): State<AppState>,
    mut req: Request,
    next: Next,
) -> Result<Response, StatusCode> {
    // 1. Try X-API-Key header (desktop sync engine)
    if let Some(key) = req
        .headers()
        .get("X-API-Key")
        .and_then(|v| v.to_str().ok())
    {
        if key == state.api_key {
            req.extensions_mut().insert(AuthUser {
                user_id: state.api_key_user_id.clone(),
                email: String::new(),
            });
            return Ok(next.run(req).await);
        }
        return Err(StatusCode::UNAUTHORIZED);
    }

    // 2. Try Authorization: Bearer <jwt>
    if let Some(auth_header) = req
        .headers()
        .get("Authorization")
        .and_then(|v| v.to_str().ok())
    {
        if let Some(token) = auth_header.strip_prefix("Bearer ") {
            match verify_access_token(token, &state.jwt_secret) {
                Ok(claims) => {
                    req.extensions_mut().insert(AuthUser {
                        user_id: claims.sub,
                        email: claims.email,
                    });
                    return Ok(next.run(req).await);
                }
                Err(_) => return Err(StatusCode::UNAUTHORIZED),
            }
        }
    }

    Err(StatusCode::UNAUTHORIZED)
}

// ─── DB helpers ──────────────────────────────────────────────────────────────

struct UserRow {
    id: String,
    email: String,
    display_name: String,
    password_hash: Option<String>,
    avatar_url: Option<String>,
}

async fn find_user_by_email(pool: &sqlx::PgPool, email: &str) -> Result<Option<UserRow>> {
    let row = sqlx::query(
        "SELECT id, email, display_name, password_hash, avatar_url FROM users WHERE email=$1",
    )
    .bind(email)
    .fetch_optional(pool)
    .await?;
    Ok(row.map(|r| UserRow {
        id: r.try_get("id").unwrap_or_default(),
        email: r.try_get("email").unwrap_or_default(),
        display_name: r.try_get("display_name").unwrap_or_default(),
        password_hash: r.try_get("password_hash").ok().flatten(),
        avatar_url: r.try_get("avatar_url").ok().flatten(),
    }))
}

async fn create_session(pool: &sqlx::PgPool, user_id: &str) -> Result<String> {
    let refresh_token = generate_opaque_token(64);
    let id = Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    let expires_at = (Utc::now() + chrono::Duration::days(30)).to_rfc3339();
    sqlx::query(
        "INSERT INTO sessions (id, user_id, refresh_token, expires_at, created_at)
         VALUES ($1,$2,$3,$4,$5)",
    )
    .bind(&id)
    .bind(user_id)
    .bind(&refresh_token)
    .bind(&expires_at)
    .bind(&now)
    .execute(pool)
    .await?;
    Ok(refresh_token)
}

fn user_json(row: &UserRow) -> Value {
    json!({
        "id": row.id,
        "email": row.email,
        "displayName": row.display_name,
        "avatarUrl": row.avatar_url,
    })
}

type HandlerResult = Result<Json<Value>, (StatusCode, Json<Value>)>;

fn err(status: StatusCode, msg: &str) -> (StatusCode, Json<Value>) {
    (status, Json(json!({ "error": msg })))
}

// ─── POST /auth/register ──────────────────────────────────────────────────────

#[derive(Deserialize)]
pub struct RegisterBody {
    email: String,
    password: String,
    #[serde(rename = "displayName")]
    display_name: Option<String>,
}

pub async fn register(
    State(state): State<AppState>,
    Json(body): Json<RegisterBody>,
) -> HandlerResult {
    let email = body.email.trim().to_lowercase();
    if email.is_empty() || body.password.len() < 8 {
        return Err(err(
            StatusCode::BAD_REQUEST,
            "Invalid email or password (min 8 characters)",
        ));
    }

    let exists = sqlx::query("SELECT id FROM users WHERE email=$1")
        .bind(&email)
        .fetch_optional(&state.pool)
        .await
        .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "Database error"))?;
    if exists.is_some() {
        return Err(err(StatusCode::CONFLICT, "Email already registered"));
    }

    use argon2::{
        password_hash::{rand_core::OsRng, PasswordHasher, SaltString},
        Argon2,
    };
    let salt = SaltString::generate(&mut OsRng);
    let hash = Argon2::default()
        .hash_password(body.password.as_bytes(), &salt)
        .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "Password hash error"))?
        .to_string();

    let id = Uuid::new_v4().to_string();
    let now = Utc::now().to_rfc3339();
    let display_name = body
        .display_name
        .unwrap_or_else(|| email.split('@').next().unwrap_or("User").to_string());

    sqlx::query(
        "INSERT INTO users (id, email, display_name, password_hash, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$5)",
    )
    .bind(&id)
    .bind(&email)
    .bind(&display_name)
    .bind(&hash)
    .bind(&now)
    .execute(&state.pool)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "Database error"))?;

    let refresh_token = create_session(&state.pool, &id)
        .await
        .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "Session error"))?;
    let access_token = create_access_token(&id, &email, &state.jwt_secret)
        .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "Token error"))?;

    Ok(Json(json!({
        "accessToken": access_token,
        "refreshToken": refresh_token,
        "user": { "id": id, "email": email, "displayName": display_name, "avatarUrl": null }
    })))
}

// ─── POST /auth/login ─────────────────────────────────────────────────────────

#[derive(Deserialize)]
pub struct LoginBody {
    email: String,
    password: String,
}

pub async fn login(
    State(state): State<AppState>,
    Json(body): Json<LoginBody>,
) -> HandlerResult {
    let email = body.email.trim().to_lowercase();
    let user = find_user_by_email(&state.pool, &email)
        .await
        .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "Database error"))?
        .ok_or_else(|| err(StatusCode::UNAUTHORIZED, "Invalid email or password"))?;

    let hash = user
        .password_hash
        .as_deref()
        .ok_or_else(|| err(StatusCode::UNAUTHORIZED, "Use Google or GitHub to sign in"))?;

    use argon2::{
        password_hash::{PasswordHash, PasswordVerifier},
        Argon2,
    };
    let parsed = PasswordHash::new(hash)
        .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "Hash error"))?;
    Argon2::default()
        .verify_password(body.password.as_bytes(), &parsed)
        .map_err(|_| err(StatusCode::UNAUTHORIZED, "Invalid email or password"))?;

    let refresh_token = create_session(&state.pool, &user.id)
        .await
        .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "Session error"))?;
    let access_token = create_access_token(&user.id, &user.email, &state.jwt_secret)
        .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "Token error"))?;

    Ok(Json(json!({
        "accessToken": access_token,
        "refreshToken": refresh_token,
        "user": user_json(&user)
    })))
}

// ─── POST /auth/refresh ───────────────────────────────────────────────────────

#[derive(Deserialize)]
pub struct RefreshBody {
    #[serde(rename = "refreshToken")]
    refresh_token: String,
}

pub async fn refresh(
    State(state): State<AppState>,
    Json(body): Json<RefreshBody>,
) -> HandlerResult {
    let row = sqlx::query(
        "SELECT s.id, s.user_id, s.expires_at, u.email
         FROM sessions s JOIN users u ON u.id = s.user_id
         WHERE s.refresh_token=$1",
    )
    .bind(&body.refresh_token)
    .fetch_optional(&state.pool)
    .await
    .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "Database error"))?
    .ok_or_else(|| err(StatusCode::UNAUTHORIZED, "Invalid refresh token"))?;

    let session_id: String = row.try_get("id").unwrap_or_default();
    let user_id: String = row.try_get("user_id").unwrap_or_default();
    let email: String = row.try_get("email").unwrap_or_default();
    let expires_at: String = row.try_get("expires_at").unwrap_or_default();

    if expires_at < Utc::now().to_rfc3339() {
        sqlx::query("DELETE FROM sessions WHERE id=$1")
            .bind(&session_id)
            .execute(&state.pool)
            .await
            .ok();
        return Err(err(StatusCode::UNAUTHORIZED, "Refresh token expired"));
    }

    sqlx::query("DELETE FROM sessions WHERE id=$1")
        .bind(&session_id)
        .execute(&state.pool)
        .await
        .ok();

    let new_refresh = create_session(&state.pool, &user_id)
        .await
        .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "Session error"))?;
    let access_token = create_access_token(&user_id, &email, &state.jwt_secret)
        .map_err(|_| err(StatusCode::INTERNAL_SERVER_ERROR, "Token error"))?;

    Ok(Json(json!({
        "accessToken": access_token,
        "refreshToken": new_refresh,
    })))
}

// ─── POST /auth/logout ────────────────────────────────────────────────────────

#[derive(Deserialize)]
pub struct LogoutBody {
    #[serde(rename = "refreshToken")]
    refresh_token: Option<String>,
}

pub async fn logout(State(state): State<AppState>, Json(body): Json<LogoutBody>) -> Json<Value> {
    if let Some(token) = body.refresh_token {
        sqlx::query("DELETE FROM sessions WHERE refresh_token=$1")
            .bind(&token)
            .execute(&state.pool)
            .await
            .ok();
    }
    Json(json!({ "ok": true }))
}

// ─── GET /auth/me (protected) ─────────────────────────────────────────────────

pub async fn me(
    State(state): State<AppState>,
    Extension(auth): Extension<AuthUser>,
) -> Result<Json<Value>, StatusCode> {
    let row = sqlx::query(
        "SELECT id, email, display_name, avatar_url FROM users WHERE id=$1",
    )
    .bind(&auth.user_id)
    .fetch_optional(&state.pool)
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?;

    match row {
        None => Ok(Json(json!({
            "id": auth.user_id,
            "email": auth.email,
            "displayName": "API User",
            "avatarUrl": null
        }))),
        Some(r) => Ok(Json(json!({
            "id": r.try_get::<String,_>("id").unwrap_or_default(),
            "email": r.try_get::<String,_>("email").unwrap_or_default(),
            "displayName": r.try_get::<String,_>("display_name").unwrap_or_default(),
            "avatarUrl": r.try_get::<Option<String>,_>("avatar_url").ok().flatten(),
        }))),
    }
}

// ─── OAuth helpers ────────────────────────────────────────────────────────────

async fn store_oauth_state(
    pool: &sqlx::PgPool,
    state_str: &str,
    provider: &str,
) -> Result<()> {
    let now = Utc::now().to_rfc3339();
    sqlx::query("INSERT INTO oauth_states (state, provider, created_at) VALUES ($1,$2,$3)")
        .bind(state_str)
        .bind(provider)
        .bind(&now)
        .execute(pool)
        .await?;
    // Clean states older than 10 minutes
    sqlx::query("DELETE FROM oauth_states WHERE created_at < $1")
        .bind(&(Utc::now() - chrono::Duration::minutes(10)).to_rfc3339())
        .execute(pool)
        .await
        .ok();
    Ok(())
}

async fn verify_and_consume_state(
    pool: &sqlx::PgPool,
    state_str: &str,
    provider: &str,
) -> bool {
    sqlx::query(
        "DELETE FROM oauth_states WHERE state=$1 AND provider=$2 RETURNING state",
    )
    .bind(state_str)
    .bind(provider)
    .fetch_optional(pool)
    .await
    .ok()
    .flatten()
    .is_some()
}

async fn find_or_create_oauth_user(
    state: &AppState,
    provider_id: &str,
    email: &str,
    name: &str,
    avatar: Option<&str>,
    id_column: &str, // "google_id" or "github_id"
) -> Result<(String, String)> {
    // 1. Find by provider ID
    let by_provider = sqlx::query(&format!(
        "SELECT id, email FROM users WHERE {}=$1",
        id_column
    ))
    .bind(provider_id)
    .fetch_optional(&state.pool)
    .await?;

    let user_id = if let Some(row) = by_provider {
        row.try_get::<String, _>("id").unwrap_or_default()
    } else {
        // 2. Find by email (link provider to existing account)
        let by_email = sqlx::query("SELECT id FROM users WHERE email=$1")
            .bind(email)
            .fetch_optional(&state.pool)
            .await?;

        if let Some(row) = by_email {
            let uid: String = row.try_get("id").unwrap_or_default();
            sqlx::query(&format!(
                "UPDATE users SET {}=$1, avatar_url=COALESCE($2, avatar_url), updated_at=$3 WHERE id=$4",
                id_column
            ))
            .bind(provider_id)
            .bind(avatar)
            .bind(Utc::now().to_rfc3339())
            .bind(&uid)
            .execute(&state.pool)
            .await
            .ok();
            uid
        } else {
            // 3. Create new user
            let id = Uuid::new_v4().to_string();
            let now = Utc::now().to_rfc3339();
            sqlx::query(&format!(
                "INSERT INTO users (id, email, display_name, {}, avatar_url, created_at, updated_at)
                 VALUES ($1,$2,$3,$4,$5,$6,$6)",
                id_column
            ))
            .bind(&id)
            .bind(email)
            .bind(name)
            .bind(provider_id)
            .bind(avatar)
            .bind(&now)
            .execute(&state.pool)
            .await?;
            id
        }
    };

    let refresh_token = create_session(&state.pool, &user_id).await?;
    let access_token = create_access_token(&user_id, email, &state.jwt_secret)?;
    Ok((access_token, refresh_token))
}

fn oauth_error_redirect(app_url: &str) -> Response {
    Redirect::temporary(&format!("{}/auth/callback?error=oauth_failed", app_url)).into_response()
}

// ─── GET /auth/google ─────────────────────────────────────────────────────────

pub async fn google_redirect(State(state): State<AppState>) -> Response {
    let client_id = match state.google_client_id.as_deref() {
        Some(id) => id.to_string(),
        None => return (StatusCode::NOT_IMPLEMENTED, "Google OAuth not configured").into_response(),
    };
    let oauth_state = generate_opaque_token(32);
    if store_oauth_state(&state.pool, &oauth_state, "google")
        .await
        .is_err()
    {
        return StatusCode::INTERNAL_SERVER_ERROR.into_response();
    }
    let redirect_uri = format!("{}/auth/callback/google", state.app_url);
    let url = format!(
        "https://accounts.google.com/o/oauth2/v2/auth?client_id={}&redirect_uri={}&response_type=code&scope=openid%20email%20profile&state={}",
        urlencoding::encode(&client_id),
        urlencoding::encode(&redirect_uri),
        oauth_state,
    );
    Redirect::temporary(&url).into_response()
}

// ─── GET /auth/github ─────────────────────────────────────────────────────────

pub async fn github_redirect(State(state): State<AppState>) -> Response {
    let client_id = match state.github_client_id.as_deref() {
        Some(id) => id.to_string(),
        None => return (StatusCode::NOT_IMPLEMENTED, "GitHub OAuth not configured").into_response(),
    };
    let oauth_state = generate_opaque_token(32);
    if store_oauth_state(&state.pool, &oauth_state, "github")
        .await
        .is_err()
    {
        return StatusCode::INTERNAL_SERVER_ERROR.into_response();
    }
    let url = format!(
        "https://github.com/login/oauth/authorize?client_id={}&scope=user:email&state={}",
        urlencoding::encode(&client_id),
        oauth_state,
    );
    Redirect::temporary(&url).into_response()
}

// ─── GET /auth/callback/google ────────────────────────────────────────────────

#[derive(Deserialize)]
pub struct OAuthCallbackParams {
    code: Option<String>,
    state: Option<String>,
    error: Option<String>,
}

pub async fn google_callback(
    State(state): State<AppState>,
    Query(params): Query<OAuthCallbackParams>,
) -> Response {
    let app_url = state.app_url.clone();
    match google_exchange(state, params).await {
        Ok((at, rt)) => Redirect::temporary(&format!(
            "{}/auth/callback?access_token={}&refresh_token={}",
            app_url,
            urlencoding::encode(&at),
            urlencoding::encode(&rt),
        ))
        .into_response(),
        Err(e) => {
            tracing::warn!("Google OAuth error: {:?}", e);
            oauth_error_redirect(&app_url)
        }
    }
}

async fn google_exchange(state: AppState, params: OAuthCallbackParams) -> Result<(String, String)> {
    if let Some(e) = params.error {
        anyhow::bail!("Provider error: {}", e);
    }
    let code = params.code.ok_or_else(|| anyhow::anyhow!("No code"))?;
    let oauth_state = params.state.ok_or_else(|| anyhow::anyhow!("No state"))?;
    if !verify_and_consume_state(&state.pool, &oauth_state, "google").await {
        anyhow::bail!("Invalid or expired OAuth state");
    }
    let client_id = state
        .google_client_id
        .as_deref()
        .ok_or_else(|| anyhow::anyhow!("No Google client ID"))?;
    let client_secret = state
        .google_client_secret
        .as_deref()
        .ok_or_else(|| anyhow::anyhow!("No Google client secret"))?;
    let redirect_uri = format!("{}/auth/callback/google", state.app_url);

    let token_resp: Value = state
        .http_client
        .post("https://oauth2.googleapis.com/token")
        .form(&[
            ("code", code.as_str()),
            ("client_id", client_id),
            ("client_secret", client_secret),
            ("redirect_uri", redirect_uri.as_str()),
            ("grant_type", "authorization_code"),
        ])
        .send()
        .await?
        .json()
        .await?;

    let id_token = token_resp["id_token"]
        .as_str()
        .ok_or_else(|| anyhow::anyhow!("No id_token in Google response"))?;

    let parts: Vec<&str> = id_token.split('.').collect();
    if parts.len() < 2 {
        anyhow::bail!("Malformed id_token");
    }
    let payload = decode_jwt_payload(parts[1])?;
    let google_id = payload["sub"]
        .as_str()
        .ok_or_else(|| anyhow::anyhow!("No sub"))?
        .to_string();
    let email = payload["email"]
        .as_str()
        .ok_or_else(|| anyhow::anyhow!("No email"))?
        .to_string();
    let name = payload["name"]
        .as_str()
        .unwrap_or(&email)
        .to_string();
    let picture = payload["picture"].as_str().map(|s| s.to_string());

    find_or_create_oauth_user(
        &state,
        &google_id,
        &email,
        &name,
        picture.as_deref(),
        "google_id",
    )
    .await
}

// ─── GET /auth/callback/github ────────────────────────────────────────────────

pub async fn github_callback(
    State(state): State<AppState>,
    Query(params): Query<OAuthCallbackParams>,
) -> Response {
    let app_url = state.app_url.clone();
    match github_exchange(state, params).await {
        Ok((at, rt)) => Redirect::temporary(&format!(
            "{}/auth/callback?access_token={}&refresh_token={}",
            app_url,
            urlencoding::encode(&at),
            urlencoding::encode(&rt),
        ))
        .into_response(),
        Err(e) => {
            tracing::warn!("GitHub OAuth error: {:?}", e);
            oauth_error_redirect(&app_url)
        }
    }
}

async fn github_exchange(state: AppState, params: OAuthCallbackParams) -> Result<(String, String)> {
    if let Some(e) = params.error {
        anyhow::bail!("Provider error: {}", e);
    }
    let code = params.code.ok_or_else(|| anyhow::anyhow!("No code"))?;
    let oauth_state = params.state.ok_or_else(|| anyhow::anyhow!("No state"))?;
    if !verify_and_consume_state(&state.pool, &oauth_state, "github").await {
        anyhow::bail!("Invalid or expired OAuth state");
    }
    let client_id = state
        .github_client_id
        .as_deref()
        .ok_or_else(|| anyhow::anyhow!("No GitHub client ID"))?;
    let client_secret = state
        .github_client_secret
        .as_deref()
        .ok_or_else(|| anyhow::anyhow!("No GitHub client secret"))?;

    let token_resp: Value = state
        .http_client
        .post("https://github.com/login/oauth/access_token")
        .header("Accept", "application/json")
        .form(&[
            ("code", code.as_str()),
            ("client_id", client_id),
            ("client_secret", client_secret),
        ])
        .send()
        .await?
        .json()
        .await?;

    let gh_token = token_resp["access_token"]
        .as_str()
        .ok_or_else(|| anyhow::anyhow!("No GitHub access_token"))?;

    let user_resp: Value = state
        .http_client
        .get("https://api.github.com/user")
        .header("Authorization", format!("Bearer {}", gh_token))
        .header("User-Agent", "TodaysMission/1.0")
        .send()
        .await?
        .json()
        .await?;

    let github_id = user_resp["id"]
        .as_i64()
        .ok_or_else(|| anyhow::anyhow!("No GitHub user ID"))?
        .to_string();
    let name = user_resp["name"]
        .as_str()
        .or_else(|| user_resp["login"].as_str())
        .unwrap_or("GitHub User")
        .to_string();
    let avatar = user_resp["avatar_url"].as_str().map(|s| s.to_string());

    let email = if let Some(e) = user_resp["email"].as_str().filter(|s| !s.is_empty()) {
        e.to_string()
    } else {
        let emails: Vec<Value> = state
            .http_client
            .get("https://api.github.com/user/emails")
            .header("Authorization", format!("Bearer {}", gh_token))
            .header("User-Agent", "TodaysMission/1.0")
            .send()
            .await?
            .json()
            .await?;
        emails
            .iter()
            .find(|e| e["primary"].as_bool().unwrap_or(false))
            .and_then(|e| e["email"].as_str())
            .ok_or_else(|| anyhow::anyhow!("No primary email on GitHub account"))?
            .to_string()
    };

    find_or_create_oauth_user(
        &state,
        &github_id,
        &email,
        &name,
        avatar.as_deref(),
        "github_id",
    )
    .await
}

// ─── JWT payload decoder (no signature check — we trust our own server response) ─

fn decode_jwt_payload(segment: &str) -> Result<Value> {
    use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine as _};
    let bytes = URL_SAFE_NO_PAD.decode(segment)?;
    Ok(serde_json::from_slice(&bytes)?)
}
