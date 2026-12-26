"""Hermes registration. Caller identity is never a model argument."""

import json
import logging
import re
import sqlite3

from hermes_constants import get_hermes_home
from .feed import Feed

log = logging.getLogger(__name__)
SCHEMA = {
    'name': 'dailies_preview',
    'description': (
        'Share meaningful image, audio and short video milestones with the user in Dailies. '
        'Use prepare to get a private folder and auto_folder. For automatic collection, export '
        'completed files into auto_folder with names like Garden_v01.png. For a curated title, '
        'render or copy a finished preview into folder (not auto_folder), then publish '
        'by filename with a short title and what changed. Reuse the same '
        'title for revisions. Skip scratch work, private content and repeated frames. '
        'Use resolve with the code after # in a Dailies reference to inspect that exact version. '
        'For a requested follow-up, publish with revises set to that code and caption the change.'
    ),
    'parameters': {'type': 'object', 'required': ['action'], 'additionalProperties': False,
                   'properties': {
                       'action': {'type': 'string', 'enum': ['prepare', 'publish', 'resolve']},
                       'filename': {'type': 'string'}, 'title': {'type': 'string'},
                       'caption': {'type': 'string'}, 'id': {'type': 'string'},
                       'revises': {'type': 'string', 'pattern': '^[a-f0-9]{10}$'},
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
                value = {'folder': str(store.inbox(session_id)), 'limit_mib': 16,
                         'auto_folder': str(store.drop(session_id))}
            elif action == 'publish':
                value = store.publish(session_id, args.get('filename'), args.get('title'),
                                      args.get('caption', ''), revises=args.get('revises'))
            elif action == 'resolve':
                value = store.resolve(session_id, str(args.get('id', '')).lstrip('#').lower())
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

    def on_turn(session_id='', parent_session_id='', model='', user_message='', **kwargs):
        if session_id:
            store.identify(session_id, parent_session_id, model=model)
            if isinstance(user_message, str) and re.search(r'(?i)\bDailies\b', user_message):
                hint = store.guidance(session_id, user_message)
                if hint:
                    return {'context': hint}
                return {'context': 'For sharing work in Dailies use dailies_preview. '
                        'Ask delegated artists to share their own meaningful checkpoints there.'}

    def on_finish(session_id='', assistant_response='', **kwargs):
        on_result('turn_end', None, session_id, assistant_response)

    def on_result(tool_name, result, session_id='', reply='', **kwargs):
        try:
            store.observe(tool_name, result, session_id, reply)
        except (OSError, ValueError, sqlite3.Error):
            log.warning('Dailies skipped an unavailable or unsupported preview')

    ctx.register_hook('subagent_start', on_child)
    ctx.register_hook('pre_llm_call', on_turn)
    ctx.register_hook('post_tool_call', on_result)
    ctx.register_hook('post_llm_call', on_finish)
    ctx.register_tool(name='dailies_preview', toolset='dailies', schema=SCHEMA, handler=tool)