import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:amppark/api/api_client.dart';
import 'package:amppark/api/models.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

class _Auth implements TokenSource {
  @override
  Future<Map<String, String>> authHeaders() async => {'authorization': 'Bearer t'};
}

http.Response _json(Object body, [int status = 200]) =>
    http.Response(jsonEncode(body), status, headers: {'content-type': 'application/json'});

ApiClient _api(MockClientHandler handler, {Duration timeout = const Duration(seconds: 5)}) =>
    ApiClient(baseUrl: 'https://api.test', auth: _Auth(), client: MockClient(handler), timeout: timeout);

const _listing = {
  'id': 'l1', 'title': 'T', 'address': '', 'latitude': 12.5, 'longitude': 77.1, 'services_offered': 'PARKING_ONLY',
  'charging_price_per_hr': 0, 'parking_price_per_hr': 2000, 'socket_type': 'x', 'status': 'UNVERIFIED',
  'verification_badge': 'HOST_ACTIVE', 'reliability_score': 1, 'photo_url': null, 'available': true,
  'last_pinged_at': null, 'created_at': '2026-10-29T08:00:00.000Z', 'host': {'id': 'h1'},
};

const _booking = {
  'id': 'bk1', 'listing_id': 'l1', 'listing_title': 'T', 'listing_address': '', 'latitude': 12.5, 'longitude': 77.1,
  'service_selected': 'PARKING_ONLY', 'start_at': '2026-10-30T04:30:00.000Z', 'end_at': '2026-10-30T05:30:00.000Z',
  'duration_hours': 1, 'vehicle_reg': null, 'amount_paise': 2000, 'paid_confirmed_at': null, 'status': 'CONFIRMED',
  'payment': null, 'host_phone': null,
};

void main() {
  test('sends the bearer header to the base URL', () async {
    late http.Request seen;
    final api = _api((r) async {
      seen = r;
      return _json({'count': 0, 'listings': []});
    });
    await api.listings();
    expect(seen.url.host, 'api.test');
    expect(seen.url.path, '/api/listings');
    expect(seen.headers['authorization'], 'Bearer t');
  });

  test('listings builds the query and omits what is not set', () async {
    final seen = <Map<String, String>>[];
    final api = _api((r) async {
      seen.add(r.url.queryParameters);
      return _json({'count': 0, 'listings': []});
    });
    await api.listings(lat: 12.97, lng: 77.59, radiusKm: 25, service: ServiceType.charging, includeFlagged: true);
    await api.listings();
    expect(seen[0], {'lat': '12.97', 'lng': '77.59', 'radiusKm': '25', 'serviceType': 'CHARGING_ONLY', 'includeFlagged': 'true'});
    expect(seen[1], isEmpty);
  });

  test('listings parses the response', () async {
    final api = _api((r) async => _json({'count': 1, 'listings': [_listing]}));
    final result = await api.listings();
    expect(result.single.id, 'l1');
  });

  test('book sends start_at in UTC with Z and the API service value', () async {
    late Map<String, dynamic> body;
    final api = _api((r) async {
      body = jsonDecode(r.body) as Map<String, dynamic>;
      return _json({'booking': _booking}, 201);
    });
    final local = DateTime(2026, 10, 30, 10, 0);
    final booking = await api.book(listingId: 'l1', service: ServiceType.parking, startAt: local, hours: 1.5, vehicleReg: 'KA01EV1234');
    expect(body['start_at'], local.toUtc().toIso8601String());
    expect((body['start_at'] as String).endsWith('Z'), isTrue);
    expect(body['service_selected'], 'PARKING_ONLY');
    expect(body['duration_hours'], 1.5);
    expect(body['listingId'], 'l1');
    expect(body['vehicle_reg'], 'KA01EV1234');
    expect(booking.id, 'bk1');
  });

  test('a 409 body becomes an ApiException with its code', () async {
    final api = _api((r) async => _json({'error': 'slot_taken'}, 409));
    await expectLater(
      api.myBookings(),
      throwsA(isA<ApiException>().having((e) => e.status, 'status', 409).having((e) => e.code, 'code', 'slot_taken')),
    );
  });

  test('a non-JSON error body becomes code unknown', () async {
    final api = _api((r) async => http.Response('<html>bad gateway</html>', 502));
    await expectLater(api.me(), throwsA(isA<ApiException>().having((e) => e.code, 'code', 'unknown').having((e) => e.status, 'status', 502)));
  });

  test('a 401 calls onUnauthorized once and throws', () async {
    var calls = 0;
    final api = _api((r) async => _json({'error': 'unauthorized'}, 401))..onUnauthorized = () => calls++;
    await expectLater(api.me(), throwsA(isA<ApiException>().having((e) => e.code, 'code', 'unauthorized')));
    expect(calls, 1);
  });

  test('a slow server throws TimeoutException', () async {
    final api = _api((r) async {
      await Future<void>.delayed(const Duration(milliseconds: 300));
      return _json({});
    }, timeout: const Duration(milliseconds: 50));
    await expectLater(api.me(), throwsA(isA<TimeoutException>()));
  });

  test('a GET is retried once after a connection error, a POST is not', () async {
    var gets = 0;
    final getApi = _api((r) async {
      gets++;
      if (gets == 1) throw http.ClientException('connection reset');
      return _json({'count': 0, 'listings': []});
    });
    expect(await getApi.listings(), isEmpty);
    expect(gets, 2);

    var posts = 0;
    final postApi = _api((r) async {
      posts++;
      throw http.ClientException('connection reset');
    });
    await expectLater(postApi.book(listingId: 'l1', service: ServiceType.both, startAt: DateTime.now(), hours: 1), throwsA(isA<http.ClientException>()));
    expect(posts, 1);
  });

  test('putPhoto sends the type and length and no Authorization header', () async {
    late http.Request seen;
    final api = _api((r) async {
      seen = r;
      return http.Response('', 200);
    });
    final bytes = Uint8List.fromList(List.filled(1234, 7));
    await api.putPhoto(
      Upload(uploadUrl: 'https://r2.example/bucket/uploads/u/x.jpg?sig=1', publicUrl: 'p', key: 'k', expiresIn: 300),
      bytes,
      'image/jpeg',
    );
    expect(seen.method, 'PUT');
    expect(seen.url.host, 'r2.example');
    expect(seen.headers['content-type'], 'image/jpeg');
    expect(seen.contentLength, 1234);
    expect(seen.headers.containsKey('authorization'), isFalse);
  });

  test('putPhoto failure throws', () async {
    final api = _api((r) async => http.Response('denied', 403));
    await expectLater(
      api.putPhoto(Upload(uploadUrl: 'https://r2.example/x', publicUrl: 'p', key: 'k', expiresIn: 300), Uint8List(3), 'image/jpeg'),
      throwsA(isA<ApiException>().having((e) => e.status, 'status', 403)),
    );
  });

  test('cancel accepts both the driver and the host response shapes', () async {
    final driver = _api((r) async => _json({'booking': _booking}));
    await driver.cancel('bk1');
    final host = _api((r) async => _json({'booking': {'id': 'bk1', 'status': 'CANCELLED'}}));
    await host.cancel('bk1');
  });

  test('deleteMe handles an empty 204', () async {
    final api = _api((r) async => http.Response('', 204));
    await api.deleteMe();
  });

  test('updateMe and updateListing send only the fields given, in API names', () async {
    final bodies = <Map<String, dynamic>>[];
    final api = _api((r) async {
      bodies.add(jsonDecode(r.body) as Map<String, dynamic>);
      return r.url.path.contains('/me')
          ? _json({'id': 'u1', 'email': null, 'full_name': 'A', 'phone': null, 'ev_model': null, 'vehicle_reg': null, 'upi_id': null})
          : _json({'listing': _listing});
    });
    await api.updateMe(fullName: 'A', upiId: 'a@okaxis');
    await api.updateListing('l1', available: false, chargingPaise: 2000);
    expect(bodies[0], {'full_name': 'A', 'upi_id': 'a@okaxis'});
    expect(bodies[1], {'available': false, 'charging_price_per_hr': 2000});
  });

  test('updateListing can set and switch off the overnight pass', () async {
    final bodies = <Map<String, dynamic>>[];
    final api = _api((r) async {
      bodies.add(jsonDecode(r.body) as Map<String, dynamic>);
      return _json({'listing': _listing});
    });
    await api.updateListing('l1', overnightPaise: 25000);
    await api.updateListing('l1', overnightPaise: 0);
    expect(bodies[0], {'overnight_price_per_night': 25000});
    expect(bodies[1], {'overnight_price_per_night': 0});
  });

  test('priceQuote sends the local weekday and hour', () async {
    late Map<String, dynamic> body;
    final api = _api((r) async {
      body = jsonDecode(r.body) as Map<String, dynamic>;
      return _json({'finalRecommendedPricePaise': 4500, 'surgeFactor': 1.5, 'scarcityMultiplier': 1.0, 'scarcityReason': 'x'});
    });
    final quote = await api.priceQuote(baseRatePaise: 3000, when: DateTime(2026, 10, 31, 9)); // a Saturday
    expect(body['dayOfWeek'], 'SATURDAY');
    expect(body['hourOfDay'], 9);
    expect(body['baseRatePaise'], 3000);
    expect(quote.paise, 4500);
  });

  test('host calls parse their responses', () async {
    final api = _api((r) async {
      if (r.url.path == '/api/hosts/bookings') {
        return _json({'bookings': [
          {'id': 'b1', 'listing_id': 'l1', 'listing_title': 'T', 'start_at': '2026-10-30T04:30:00.000Z', 'end_at': '2026-10-30T05:30:00.000Z',
           'service_selected': 'PARKING_ONLY', 'vehicle_reg': 'KA01EV1234', 'amount_paise': 2000, 'status': 'CONFIRMED', 'paid_confirmed_at': null},
        ]});
      }
      if (r.url.path.endsWith('/paid')) {
        return _json({'booking': {'id': 'b1', 'listing_id': 'l1', 'listing_title': 'T', 'start_at': '2026-10-30T04:30:00.000Z',
          'end_at': '2026-10-30T05:30:00.000Z', 'service_selected': 'PARKING_ONLY', 'vehicle_reg': null, 'amount_paise': 2000,
          'status': 'CONFIRMED', 'paid_confirmed_at': '2026-10-30T05:00:00.000Z'}});
      }
      return _json({'listings': [_listing]});
    });
    expect((await api.hostBookings()).single.vehicleReg, 'KA01EV1234');
    expect((await api.markPaid('b1')).paidConfirmedAt, isNotNull);
    expect((await api.myListings()).single.id, 'l1');
  });

  test('report sends the API report type and parses the result', () async {
    late Map<String, dynamic> body;
    final api = _api((r) async {
      body = jsonDecode(r.body) as Map<String, dynamic>;
      return _json({
        'report': {'id': 'r1', 'report_type': 'OCCUPIED', 'created_at': '2026-10-29T09:00:00.000Z'},
        'listing': {'id': 'l1', 'status': 'VERIFIED_WORKING', 'reliability_score': 0.7},
        'backupRouting': null,
      }, 201);
    });
    final result = await api.report('l1', ReportType.busy, comment: 'queue');
    expect(body, {'listingId': 'l1', 'reportType': 'OCCUPIED', 'comment': 'queue'});
    expect(result.reliabilityScore, 0.7);
  });
}
