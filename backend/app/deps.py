from typing import Annotated

from fastapi import Depends
from sqlalchemy.orm import Session

from app.db import get_db

# Use as a route parameter type to get a database session: `def route(db: DbSession)`.
DbSession = Annotated[Session, Depends(get_db)]
