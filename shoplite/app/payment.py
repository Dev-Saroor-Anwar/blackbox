"""Taking payments. This is the file the bad release breaks."""

from app.releases import current_release

# How long the (pretend) payment provider takes to answer, in milliseconds.
PROVIDER_RESPONSE_MS = 120


class PaymentTimeout(Exception):
    """The payment provider didn't answer in time."""


def charge(amount: int) -> str:
    """Charge the customer and return a payment reference.

    The good release waits up to 2000 ms for the provider. The bad release cuts that to
    50 ms, less than the provider needs, so every payment fails: a realistic one-line bug.
    """
    timeout_ms = 50 if current_release().bad else 2000
    if timeout_ms < PROVIDER_RESPONSE_MS:
        raise PaymentTimeout(f"No answer from the payment provider within {timeout_ms} ms")
    return f"pay_{amount}"
