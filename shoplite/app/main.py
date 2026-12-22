import hmac
from datetime import UTC, datetime
from pathlib import Path
from typing import Annotated

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel, Field
from starlette.background import BackgroundTask

from app import blackbox
from app.config import get_settings
from app.payment import PaymentTimeout, charge
from app.releases import current_release, switch_release

app = FastAPI(title="ShopLite", description="The demo shop Blackbox watches", version="0.1.0")

# Prices in rupees. They live on the server, so a customer can't choose their own.
PRODUCTS = {
    "mug": {"name": "Coffee mug", "price": 299},
    "notebook": {"name": "Notebook", "price": 149},
    "lamp": {"name": "Desk lamp", "price": 899},
}


class CheckoutIn(BaseModel):
    product: str
    quantity: int = Field(default=1, ge=1, le=10)


class ReleaseIn(BaseModel):
    bad: bool


def require_api_key(x_api_key: Annotated[str | None, Header()] = None) -> None:
    """Only the demo's owner may break the shop. Open in development if no key is set."""
    settings = get_settings()
    if not settings.blackbox_api_key and settings.environment == "development":
        return
    given = (x_api_key or "").encode()
    expected = settings.blackbox_api_key.encode()
    if not expected or not hmac.compare_digest(given, expected):
        raise HTTPException(401, "Invalid or missing X-API-Key")


@app.exception_handler(PaymentTimeout)
def payment_timeout(request: Request, error: PaymentTimeout) -> JSONResponse:
    """Tell the customer straight away; report to Blackbox after the reply is sent."""
    return JSONResponse(
        status_code=502,
        content={"detail": "Payment failed. You have not been charged."},
        background=BackgroundTask(
            blackbox.report_error,
            error,
            f"{request.method} {request.url.path}",
            current_release(),
            datetime.now(UTC),
        ),
    )


@app.get("/", include_in_schema=False)
def shop_page() -> FileResponse:
    return FileResponse(Path(__file__).parent / "index.html")


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "release": "bad" if current_release().bad else "good"}


@app.get("/products")
def products() -> dict:
    return PRODUCTS


@app.post("/checkout")
def checkout(order: CheckoutIn) -> dict:
    product = PRODUCTS.get(order.product)
    if product is None:
        raise HTTPException(404, "No such product")
    total = product["price"] * order.quantity
    return {"status": "paid", "total": total, "payment": charge(total)}


@app.post("/release", dependencies=[Depends(require_api_key)])
def release(data: ReleaseIn) -> dict:
    """Deploy the bad release ({"bad": true}) or go back to the good one ({"bad": false})."""
    new = switch_release(data.bad)
    return {
        "release": "bad" if new.bad else "good",
        "sha": new.sha,
        "reported_to_blackbox": blackbox.report_release(new),
    }
