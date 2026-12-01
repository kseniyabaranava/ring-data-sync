import hashlib
import hmac
import io
import json
import os
import tempfile
import unittest
from unittest.mock import patch

from webhook.receiver import handle


class ReceiverTest(unittest.TestCase):
    def test_delivery_retry_and_ack_race(self):
        with tempfile.TemporaryDirectory() as tmp, patch.dict(os.environ, QUEUE_DB=tmp + '/queue',
                QUEUE_TOKEN='test-only', VERIFY_TOKEN='challenge-only', OURA_CLIENT_SECRET='fixture', OURA_USER_ID='owner'):
            def call(path, body=b'', method='POST', **headers):
                return handle(dict(PATH_INFO=path, REQUEST_METHOD=method, CONTENT_LENGTH=str(len(body)),
                                   **{'wsgi.input': io.BytesIO(body)}, **headers))

            event = json.dumps(dict(user_id='owner', data_type='sleep', event_type='update', object_id='synthetic')).encode()
            stamp = '12345'
            signed = dict(HTTP_X_OURA_TIMESTAMP=stamp, HTTP_X_OURA_SIGNATURE=hmac.new(
                b'fixture', stamp.encode() + event, hashlib.sha256).hexdigest().upper())
            auth = dict(HTTP_AUTHORIZATION='Bearer test-only')
            self.assertEqual(call('/oura', method='GET', QUERY_STRING='verification_token=challenge-only&challenge=abc')[1], {'challenge':'abc'})
            self.assertEqual(call('/oura', event)[0], '403 Forbidden')
            self.assertEqual(call('/pending', method='GET')[0], '403 Forbidden')
            self.assertEqual(call('/oura', event, **signed)[0], '200 OK')
            first = call('/pending', method='GET', **auth)[1]['events'][0]
            call('/oura', event, **signed)
            call('/ack', json.dumps(first).encode(), **auth)
            pending = call('/pending', method='GET', **auth)[1]['events']
            self.assertEqual(len(pending), 1)
            self.assertGreater(pending[0]['seq'], first['seq'])
            call('/ack', json.dumps(pending[0]).encode(), **auth)
            self.assertEqual(call('/pending', method='GET', **auth)[1]['events'], [])
