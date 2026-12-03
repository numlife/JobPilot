"""服务配置。所有值来自环境变量或 .env，绝不写入扩展。"""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="JOBPILOT_",
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    version: str = "0.3.0"
    host: str = "127.0.0.1"
    port: int = 8765

    provider: str = "openai_compatible"
    base_url: str = "http://127.0.0.1:11434/v1"
    api_key: str = ""
    model: str = "qwen2.5-14b-instruct"
    timeout_sec: float = 40.0
    max_output_tokens: int = 2048

    # 空字符串表示本机免鉴权；一旦设置，所有 /v1 端点必须携带匹配的 token。
    token: str = ""
    allowed_origins: str = "*"

    max_fields: int = 200
    max_evidence: int = 40
    max_body_bytes: int = 256 * 1024

    @property
    def origins(self) -> list[str]:
        return [item.strip() for item in self.allowed_origins.split(",") if item.strip()]


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
