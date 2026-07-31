pub struct Config {
    pub database_url: String,
    pub api_key: String,
    pub api_key_user_id: String,
    pub port: u16,
    pub jwt_secret: String,
    pub google_client_id: Option<String>,
    pub google_client_secret: Option<String>,
    pub github_client_id: Option<String>,
    pub github_client_secret: Option<String>,
    pub app_url: String,
}

const INSECURE_JWT_DEFAULT: &str = "change-me-in-production-at-least-32-chars";

impl Config {
    pub fn from_env() -> anyhow::Result<Self> {
        dotenvy::dotenv().ok();

        let database_url = std::env::var("DATABASE_URL")
            .map_err(|_| anyhow::anyhow!("DATABASE_URL is required"))?;
        let api_key = std::env::var("API_KEY")
            .map_err(|_| anyhow::anyhow!("API_KEY is required"))?;
        let api_key_user_id =
            std::env::var("API_KEY_USER_ID").unwrap_or_else(|_| "default".to_string());
        let port = std::env::var("PORT")
            .unwrap_or_else(|_| "3948".to_string())
            .parse::<u16>()
            .unwrap_or(3948);
        let app_url =
            std::env::var("APP_URL").unwrap_or_else(|_| "http://localhost:5173".to_string());

        let jwt_secret = std::env::var("JWT_SECRET").unwrap_or_default();
        if jwt_secret.is_empty() || jwt_secret == INSECURE_JWT_DEFAULT {
            // Fail hard in production; warn loudly in local dev
            let is_local = app_url.contains("localhost") || app_url.contains("127.0.0.1");
            if is_local {
                tracing::warn!(
                    "JWT_SECRET is not set or is insecure. Set a strong random value in production. \
                     Generating a temporary one for this session — tokens will be invalidated on restart."
                );
                // Temporary in-memory secret for local dev
                use rand::Rng;
                let tmp: String = rand::thread_rng()
                    .sample_iter(&rand::distributions::Alphanumeric)
                    .take(64)
                    .map(char::from)
                    .collect();
                return Ok(Self {
                    database_url,
                    api_key,
                    api_key_user_id,
                    port,
                    jwt_secret: tmp,
                    google_client_id: std::env::var("GOOGLE_CLIENT_ID").ok(),
                    google_client_secret: std::env::var("GOOGLE_CLIENT_SECRET").ok(),
                    github_client_id: std::env::var("GITHUB_CLIENT_ID").ok(),
                    github_client_secret: std::env::var("GITHUB_CLIENT_SECRET").ok(),
                    app_url,
                });
            } else {
                anyhow::bail!(
                    "JWT_SECRET must be set to a strong random value in production. \
                     Generate one with: openssl rand -hex 32"
                );
            }
        }

        if jwt_secret.len() < 32 {
            anyhow::bail!("JWT_SECRET must be at least 32 characters long");
        }

        Ok(Self {
            database_url,
            api_key,
            api_key_user_id,
            port,
            jwt_secret,
            google_client_id: std::env::var("GOOGLE_CLIENT_ID").ok(),
            google_client_secret: std::env::var("GOOGLE_CLIENT_SECRET").ok(),
            github_client_id: std::env::var("GITHUB_CLIENT_ID").ok(),
            github_client_secret: std::env::var("GITHUB_CLIENT_SECRET").ok(),
            app_url,
        })
    }
}
