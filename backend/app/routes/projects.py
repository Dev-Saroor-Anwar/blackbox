import secrets
import uuid

from fastapi import APIRouter, HTTPException

from app.deps import DbSession, FoundProject, LoggedInUser, hash_key
from app.integrations.github_login import install_url
from app.models import DEMO_PROJECT_ID, Project
from app.schemas import ApiKeyOut, ProjectOut, ProjectsOut
from app.services.projects import can_see, list_projects

router = APIRouter(prefix="/projects", tags=["projects"])


@router.get("", response_model=ProjectsOut)
def my_projects(db: DbSession, user: LoggedInUser) -> ProjectsOut:
    """The repositories this person connected, or can see because a teammate did."""
    return ProjectsOut(
        projects=[_out(project, last) for project, last in list_projects(db, user)],
        install_url=install_url(),
    )


@router.get("/current", response_model=ProjectOut)
def one_project(project: FoundProject) -> ProjectOut:
    """The project named by ?project=."""
    return _out(project, None)


@router.post("/{project_id}/key", response_model=ApiKeyOut)
def new_key(project_id: uuid.UUID, db: DbSession, user: LoggedInUser) -> ApiKeyOut:
    """Make a key for the project's app to report errors with. An earlier key stops working."""
    if project_id == DEMO_PROJECT_ID or not can_see(db, user, project_id):
        raise HTTPException(404, "No such project")
    key = f"bbx_{secrets.token_urlsafe(32)}"
    db.get_one(Project, project_id).api_key_hash = hash_key(key)
    db.commit()
    return ApiKeyOut(key=key)


def _out(project: Project, last_event_at) -> ProjectOut:
    demo = project.id == DEMO_PROJECT_ID
    return ProjectOut(
        id="demo" if demo else str(project.id),
        name=project.name,
        private=project.private,
        connected=demo or project.installation_id is not None,
        has_key=project.api_key_hash is not None,
        last_event_at=last_event_at,
    )
