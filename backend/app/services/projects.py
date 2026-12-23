"""Projects (one per repository) and who may see them."""

import uuid
from dataclasses import dataclass

from sqlalchemy import delete, func, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.models import DEMO_PROJECT_ID, Event, Project, ProjectMember, User


@dataclass(frozen=True)
class Repo:
    """A repository our GitHub App is installed on."""

    github_repo_id: int
    name: str
    private: bool
    installation_id: int


def can_see(db: Session, user: User | None, project_id: uuid.UUID) -> bool:
    """The one place that decides who sees what: the demo is public, the rest is members only."""
    if project_id == DEMO_PROJECT_ID:
        return True
    if user is None:
        return False
    return db.get(ProjectMember, (user.id, project_id)) is not None


def connect_repo(db: Session, repo: Repo) -> uuid.UUID:
    """Create the repository's project, or bring its name and visibility up to date."""
    values = {
        "name": repo.name,
        "private": repo.private,
        "installation_id": repo.installation_id,
    }
    project_id = db.scalar(
        insert(Project)
        .values(id=uuid.uuid4(), github_repo_id=repo.github_repo_id, **values)
        .on_conflict_do_update(index_elements=["github_repo_id"], set_=values)
        .returning(Project.id)
    )
    db.commit()
    assert project_id is not None
    return project_id


def disconnect_repos(db: Session, installation_id: int, github_repo_ids: list[int]) -> None:
    db.execute(
        update(Project)
        .where(
            Project.installation_id == installation_id,
            Project.github_repo_id.in_(github_repo_ids),
        )
        .values(installation_id=None)
    )
    db.commit()


def disconnect_installation(db: Session, installation_id: int) -> None:
    db.execute(
        update(Project)
        .where(Project.installation_id == installation_id)
        .values(installation_id=None)
    )
    db.commit()


def save_login(
    db: Session, github_id: int, login: str, avatar_url: str | None, repos: list[Repo]
) -> uuid.UUID:
    """Remember who logged in, and give them exactly the repositories GitHub says they can see."""
    profile = {"login": login, "avatar_url": avatar_url}
    user_id = db.scalar(
        insert(User)
        .values(id=uuid.uuid4(), github_id=github_id, **profile)
        .on_conflict_do_update(index_elements=["github_id"], set_=profile)
        .returning(User.id)
    )
    assert user_id is not None
    project_ids = [connect_repo(db, repo) for repo in repos]
    db.execute(
        delete(ProjectMember).where(
            ProjectMember.user_id == user_id, ProjectMember.project_id.not_in(project_ids)
        )
    )
    if project_ids:
        db.execute(
            insert(ProjectMember)
            .values([{"user_id": user_id, "project_id": p} for p in project_ids])
            .on_conflict_do_nothing()
        )
    db.commit()
    return user_id


def list_projects(db: Session, user: User) -> list[tuple[Project, object]]:
    """(project, time of its newest event) for everything this person may see."""
    newest = (
        select(func.max(Event.occurred_at)).where(Event.project_id == Project.id).scalar_subquery()
    )
    rows = db.execute(
        select(Project, newest)
        .join(ProjectMember, ProjectMember.project_id == Project.id)
        .where(ProjectMember.user_id == user.id)
        .order_by(newest.desc().nulls_last(), Project.name)
    )
    return [(project, last) for project, last in rows]
