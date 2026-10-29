import 'dart:async';

import 'package:amppark/api/api_client.dart';
import 'package:amppark/util/errors.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

const _codes = [
  'unauthorized',
  'invalid_input',
  'not_found',
  'rate_limited',
  'slot_taken',
  'too_many_active',
  'listing_unavailable',
  'own_listing',
  'service_not_offered',
  'cannot_check_in',
  'cannot_cancel',
  'not_payable',
  'already_reported',
  'too_many_listings',
  'uploads_not_configured',
];

void main() {
  final generic = errorText(Exception('???'));

  test('every API error code has its own message', () {
    for (final code in _codes) {
      final text = errorText(ApiException(status: 400, code: code));
      expect(text, isNotEmpty, reason: code);
      expect(text, isNot(generic), reason: code);
    }
  });

  test('invalid_input shows the server message when there is one', () {
    expect(errorText(ApiException(status: 400, code: 'invalid_input', message: 'upi_id must look like name@bank')), contains('upi_id must look like name@bank'));
  });

  test('network problems read as a connection problem, not a bug', () {
    final offline = errorText(TimeoutException('slow'));
    expect(offline, isNot(generic));
    expect(errorText(http.ClientException('reset')), offline);
  });

  test('anything else falls back to the generic message', () {
    expect(errorText(ApiException(status: 500, code: 'internal')), generic);
  });
}
