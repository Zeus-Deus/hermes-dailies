"""Hermes registration. Caller identity is never a model argument."""

import json
import logging
import sqlite3

from hermes_constants import get_hermes_home
from .feed import Feed

log = logging.getLogger(__name__)
SCHEMA = {
    'name': 'dailies_preview',
    'description': (
        'Share meaningful image, audio and short video milestones with the user in Dailies. '
        'Use prepare to get your private export folder. Render or copy a finished preview '
        'there, then publish by filename with a short title and what changed. Reuse the same '
        'title for revisions. Skip scratch work, private content and repeated frames. '
        'Use resolve with an id from a user Dailies reference to inspect that exact version.'
    ),
    'parameters': {'type': 'object', 'required': ['action'], 'additionalProperties': False,
                   'properties': {
                       'action': {'type': 'string', 'enum': ['prepare', 'publish', 'resolve']},
                       'filename': {'type': 'string'}, 'title': {'type': 'string'},
                       'caption': {'type': 'string'}, 'id': {'type': 'string'},
                   }},
}


def register(ctx):
    store = Feed(get_hermes_home())

    def tool(args, session_id=None, **kwargs):
        if not session_id:
            return json.dumps({'error': 'No active session'})
        try:
            action = args.get('action')
            if action == 'prepare':
                value = {'folder': str(store.inbox(session_id)), 'limit_mib': 16}
            elif action == 'publish':
                value = store.publish(session_id, args.get('filename'), args.get('title'),
                                      args.get('caption', ''))
            elif action == 'resolve':
                value = store.resolve(session_id, args.get('id'))
            else:
                raise ValueError('Choose prepare, publish or resolve')
            return json.dumps(value)
        except ValueError as exc:
            return json.dumps({'error': str(exc)})
        except (OSError, sqlite3.Error):
            return json.dumps({'error': 'Check the preview folder and retry'})

    def on_child(parent_session_id='', child_session_id='', child_subagent_id='', **kwargs):
        if parent_session_id and child_session_id:
            store.identify(child_session_id, parent_session_id, child_subagent_id)

    def on_turn(session_id='', parent_session_id='', model='', **kwargs):
        if session_id:
            store.identify(session_id, parent_session_id, model=model)

    def on_result(tool_name, result, session_id='', **kwargs):
        try:
            store.observe(tool_name, result, session_id)
        except (OSError, ValueError, sqlite3.Error):
            log.warning('Dailies skipped an unavailable or unsupported preview')

    ctx.register_hook('subagent_start', on_child)
    ctx.register_hook('pre_llm_call', on_turn)
    ctx.register_hook('post_tool_call', on_result)
    ctx.register_tool(name='dailies_preview', toolset='dailies', schema=SCHEMA, handler=tool)
