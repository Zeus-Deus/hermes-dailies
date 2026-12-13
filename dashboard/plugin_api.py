"""Read-only API. The client never supplies filesystem paths."""

import base64
import importlib.util
from pathlib import Path

from fastapi import APIRouter, HTTPException, Query
from hermes_constants import get_hermes_home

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


@router.get('/media')
def media(session: str = Query(min_length=1, max_length=1024),
          key: str = Query(pattern='^[0-9a-f]{24}$')):
    item = feed.Feed(get_hermes_home()).media(session, key)
    if not item:
        raise HTTPException(404, 'Preview unavailable')
    mime, raw = item
    return {'mime': mime, 'base64': base64.b64encode(raw).decode('ascii')}
