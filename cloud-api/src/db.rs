use anyhow::Result;
use sqlx::PgPool;

pub async fn create_pool(database_url: &str) -> Result<PgPool> {
    let pool = sqlx::postgres::PgPoolOptions::new()
        .max_connections(10)
        .connect(database_url)
        .await?;
    Ok(pool)
}

pub async fn run_migrations(pool: &PgPool) -> Result<()> {
    sqlx::query(include_str!("../migrations/001_init.sql"))
        .execute(pool)
        .await?;
    sqlx::query(include_str!("../migrations/002_auth.sql"))
        .execute(pool)
        .await?;
    Ok(())
}
