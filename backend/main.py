import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, WebSocket
from fastapi.staticfiles import StaticFiles

from . import config
from .paths import resource_root, app_data_root
from .udp_listener import start_listener
from .ws_server import connect, broadcast_loop
from .rest_api import router
from .session_recorder import recorder

_FRONTEND = resource_root() / "frontend"
_DATA = app_data_root() / "data"

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s — %(message)s",
)
log = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    _DATA.mkdir(exist_ok=True)
    recorder.start()
    await start_listener()
    task = asyncio.create_task(broadcast_loop())
    log.info("Backend ready — http://%s:%d", config.HTTP_HOST, config.HTTP_PORT)
    yield
    task.cancel()


app = FastAPI(title="FH6 Telemetry", lifespan=lifespan)
app.include_router(router)


@app.middleware("http")
async def revalidate_static_files(request, call_next):
    """Le navigateur revalide les fichiers statiques à chaque chargement (ETag → 304,
    quasi gratuit) : après une mise à jour, plus de dashboard.js périmé en cache."""
    response = await call_next(request)
    if not request.url.path.startswith("/api"):
        response.headers["Cache-Control"] = "no-cache"
    return response


@app.websocket("/ws")
async def websocket_endpoint(ws: WebSocket):
    await connect(ws)


app.mount("/", StaticFiles(directory=str(_FRONTEND), html=True), name="static")


def main():
    import uvicorn
    uvicorn.run(
        "backend.main:app",
        host=config.HTTP_HOST,
        port=config.HTTP_PORT,
        reload=False,
    )


if __name__ == "__main__":
    main()
