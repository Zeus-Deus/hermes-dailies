"""Preview API. The client never supplies filesystem paths."""

import base64
import importlib.util
from pathlib import Path

from fastapi import APIRouter, HTTPException, Query
from hermes_constants import get_hermes_home
from pydantic import BaseModel, ConfigDict, Field

# The host loads the dashboard file as a standalone module, outside the agent package.
spec = importlib.util.spec_from_file_location('dailies_feed', Path(__file__).resolve().parents[1] / 'feed.py')
if not spec or not spec.loader:
    raise ImportError('Missing Dailies module')
feed = importlib.util.module_from_spec(spec)
spec.loader.exec_module(feed)
router = APIRouter()


@router.get('/feed')
def listing(session: str = Query(min_length=1, max_length=1024), before: int = Query(0, ge=0)):
    return {'items': feed.Feed(get_hermes_home()).listing(session, before)}


@router.get('/head')
def head(session: str = Query(min_length=1, max_length=1024)):
    store = feed.Feed(get_hermes_home())
    return {'head': store.head(session), **store.status()}


class SyncRequest(BaseModel):
    model_config = ConfigDict(extra='forbid', strict=True)
    session: str = Field(min_length=1, max_length=1024)


@router.post('/sync')
def sync(item: SyncRequest):
    store = feed.Feed(get_hermes_home())
    status = store.sync(item.session)
    return {'head': store.head(item.session), **store.status(), **status}


@router.get('/review')
def review(session: str = Query(min_length=1, max_length=1024),
           since: int = Query(0, ge=0, le=2**63-1),
           through: int = Query(0, ge=0, le=2**63-1),
           offset: int = Query(0, ge=0, le=2**31-1),
           highlights: bool = False,
           saved: str | None = Query(None, max_length=6400),
           series: str = Query('', max_length=64),
           producer: str = Query('', max_length=64),
           priorities: str = Query('', max_length=5000)):
    keys = None if saved is None else saved.split(',')
    return feed.Feed(get_hermes_home()).review(
        session, since, through, offset, highlights, keys, series, producer,
        priorities.split(',') if priorities else ())


@router.get('/media')
def media(session: str = Query(min_length=1, max_length=1024),
          key: str = Query(pattern='^[0-9a-f]{24}$'),
          offset: int = Query(0, ge=0, le=feed.MAX_FILE),
          size: int = Query(384 * 1024, ge=1, le=feed.MAX_CHUNK)):
    item = feed.Feed(get_hermes_home()).chunk(session, key, offset, size)
    if not item:
        raise HTTPException(404, 'Preview unavailable')
    mime, raw, size = item
    return {'mime': mime, 'size': size, 'base64': base64.b64encode(raw).decode('ascii')}


@router.get('/poster')
def poster(session: str = Query(min_length=1, max_length=1024),
           key: str = Query(pattern='^[0-9a-f]{24}$')):
    raw = feed.Feed(get_hermes_home()).poster(session, key)
    if not raw:
        raise HTTPException(404, 'No still for this preview')
    return {'mime': 'image/jpeg', 'base64': base64.b64encode(raw).decode('ascii')}


class Selection(BaseModel):
    """Local picker bytes only; the API has no path or URL reader."""
    model_config = ConfigDict(extra='forbid', strict=True)
    session: str = Field(min_length=1, max_length=1024)
    transfer: str = Field(pattern='^[0-9a-f]{32}$')
    batch: str = Field(pattern='^[0-9a-f]{32}$')
    offset: int = Field(ge=0, lt=feed.MAX_FILE)
    title: str = Field(min_length=1, max_length=80)
    suffix: str = Field(max_length=5)
    final: bool
    content: str = Field(min_length=1, max_length=524288)


@router.post('/import')
def import_selection(item: Selection):
    try:
        return feed.Feed(get_hermes_home()).receive(
            item.session, item.transfer, item.offset,
            base64.b64decode(item.content, validate=True), item.final,
            item.title, item.suffix, item.batch)
    except ValueError as exc:
        raise HTTPException(400, 'Could not import this selection') from exc