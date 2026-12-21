"""Anonymous game-seat API client; no private inMynd credentials."""
import json
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from . import to_wire

class MatchClient:
    def __init__(self, base, mode, timeout=20):
        if mode not in ('defense', 'no-defense'):
            raise ValueError('Unknown mode')
        self.base = base.rstrip('/') + '/' + mode + '/api/'
        self.timeout = timeout
        self.code = self.token = None

    def request(self, route, data=None):
        headers = {'Accept': 'application/json'}
        if self.token:
            headers['Authorization'] = 'Bearer ' + self.token
        if data is not None:
            headers['Content-Type'] = 'application/json'
        request = Request(self.base + route, headers=headers,
                          data=None if data is None else json.dumps(data).encode())
        try:
            with urlopen(request, timeout=self.timeout) as response:
                return json.load(response)
        except HTTPError as error:
            try:
                message = json.load(error).get('error', str(error))
            finally:
                error.close()
            raise ValueError(message) from None

    def bots(self):
        return self.request('bots')

    def create(self, name='', opponent=None, color='white', evaluation=True):
        result = self.request('evaluations' if evaluation else 'practice',
                              {'name': name, 'botId': opponent, 'humanColor': color})
        self.code, self.token = result['code'], result['token']
        return result['state']

    def join(self, code, name=''):
        result = self.request(f'rooms/{code}/join', {'name': name})
        self.code, self.token = result['code'], result['token']
        return result['state']

    def state(self):
        return self.request(f'rooms/{self.code}/state')

    def observation(self):
        client = self
        class Observation(dict):
            def preview(self, attack):
                return client.request(f'rooms/{client.code}/preview', {'attack': to_wire(attack)})
        return Observation(self.request(f'rooms/{self.code}/observation'))

    def move(self, state, plan):
        return self.request(f'rooms/{self.code}/plan',
                            {'gameId': state['gameId'], 'timelineId': state['timelineId'],
                             'round': state['moveNumber'], 'plan': to_wire(plan)})

    def leave(self):
        if self.code:
            try:
                return self.request(f'rooms/{self.code}/leave', {})
            finally:
                self.code = self.token = None
