from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


BACKEND_ROOT = Path(__file__).resolve().parent.parent
PROJECT_ROOT = BACKEND_ROOT.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(PROJECT_ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: str = f"sqlite:///{BACKEND_ROOT / 'data' / 'qa101.db'}"
    vision_mode: str = "mock"
    openai_api_key: str = ""
    openai_vision_model: str = "gpt-4o"
    openai_chat_model: str = "gpt-4o-mini"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    prepared_by: str = "Quality Engineering"
    upload_dir: Path = BACKEND_ROOT / "data" / "uploads"
    photo_dir: Path = BACKEND_ROOT / "data" / "photos"
    photo_max_bytes: int = 8 * 1024 * 1024
    sample_drawings_dir: Path = PROJECT_ROOT / "data" / "sample_drawings"
    samples_dir: Path = PROJECT_ROOT / "samples"
    jwt_secret: str = "qa101-demo-local-only-not-for-production"
    jwt_expire_minutes: int = 720
    jwt_algorithm: str = "HS256"

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def live_vision_available(self) -> bool:
        return self.vision_mode.lower() == "live" and bool(self.openai_api_key.strip())

    @property
    def llm_available(self) -> bool:
        return bool(self.openai_api_key.strip())


@lru_cache
def get_settings() -> Settings:
    return Settings()
