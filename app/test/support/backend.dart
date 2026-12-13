import 'dart:async';
import 'dart:convert';

import 'package:amppark/api/api_client.dart';
import 'package:http/http.dart' as http;

import 'fakes.dart';

/// A small fake of the API for widget tests that need several endpoints.
class FakeBackend {
  final requests = <http.Request>[];

  Map<String, dynamic> profile = {...profileJson};
  List<Map<String, dynamic>> vehicles = [olaJson];
  List<Map<String, dynamic>> reports = [];

  int bookCalls = 0;
  Map<String, dynamic>? lastBookBody;
  int bookAmountPaise = 6000;

  /// While set, POST /api/bookings waits for it (so a test can tap again mid-request).
  Completer<void>? bookGate;
  http.Response Function(http.Request)? onBook;

  final reportBodies = <Map<String, dynamic>>[];

  /// While set, POST /api/reports waits for it.
  Completer<void>? reportGate;
  http.Response Function(http.Request)? onReport;

  final onboardBodies = <Map<String, dynamic>>[];
  Completer<void>? onboardGate;
  http.Response Function(http.Request)? onOnboard;

  http.Response Function(http.Request)? onUpdateMe;

  final tripBodies = <Map<String, dynamic>>[];
  List<Map<String, dynamic>> crowdModes = [];
  Map<String, dynamic> driverPaidBooking = bookingJson();

  int deleteMeCalls = 0;
  Completer<void>? deleteMeGate;
  http.Response Function(http.Request)? onDeleteMe;

  final presignBodies = <Map<String, dynamic>>[];
  http.Response Function(http.Request)? onPresign;

  /// PUTs to the fake storage host (r2.test).
  final uploads = <http.Request>[];

  final quoteBodies = <Map<String, dynamic>>[];
  int quotePaise = 4500;

  /// What `GET /api/listings/:id` returns; null means 404.
  Map<String, dynamic>? listing;

  ApiClient get api => apiWith(_handle, FakeAuthService());

  Iterable<http.Request> where(String method, String path) => requests.where((r) => r.method == method && r.url.path == path);

  Future<http.Response> _handle(http.Request r) async {
    requests.add(r);
    if (r.method == 'PUT' && r.url.host == 'r2.test') {
      uploads.add(r);
      return http.Response('', 200);
    }
    final key = '${r.method} ${r.url.path}';
    switch (key) {
      case 'GET /api/me':
        return jsonResponse(profile);
      case 'DELETE /api/me':
        deleteMeCalls++;
        if (deleteMeGate != null) await deleteMeGate!.future;
        return onDeleteMe?.call(r) ?? http.Response('', 204);
      case 'PUT /api/me':
        if (onUpdateMe != null) return onUpdateMe!(r);
        profile = {...profile, ...jsonDecode(r.body) as Map<String, dynamic>};
        return jsonResponse(profile);
      case 'POST /api/range/trips':
        tripBodies.add(jsonDecode(r.body) as Map<String, dynamic>);
        return jsonResponse({'id': 't1'}, 201);
      case 'GET /api/range/crowd':
        return jsonResponse({'ev_model': r.url.queryParameters['ev_model'], 'modes': crowdModes});
      case 'GET /api/ev/database':
        return jsonResponse({'vehicles': vehicles});
      case 'POST /api/hosts/onboard':
        onboardBodies.add(jsonDecode(r.body) as Map<String, dynamic>);
        if (onboardGate != null) await onboardGate!.future;
        return onOnboard?.call(r) ?? jsonResponse({'listing': listingJson('new1', onboardBodies.last['title'] as String)}, 201);
      case 'POST /api/uploads/presign':
        presignBodies.add(jsonDecode(r.body) as Map<String, dynamic>);
        return onPresign?.call(r) ??
            jsonResponse({
              'upload_url': 'https://r2.test/bucket/uploads/u1/x.jpg?sig=1',
              'public_url': 'https://cdn.test/uploads/u1/x.jpg',
              'key': 'uploads/u1/x.jpg',
              'expires_in': 300,
            });
      case 'POST /api/pricing/dynamic-quote':
        quoteBodies.add(jsonDecode(r.body) as Map<String, dynamic>);
        return jsonResponse({'finalRecommendedPricePaise': quotePaise, 'surgeFactor': 1.5, 'scarcityMultiplier': 1.0, 'scarcityReason': 'x'});
      case 'POST /api/reports':
        reportBodies.add(jsonDecode(r.body) as Map<String, dynamic>);
        if (reportGate != null) await reportGate!.future;
        return onReport?.call(r) ??
            jsonResponse({
              'report': {'id': 'r1', 'report_type': 'WORKING', 'created_at': '2026-10-29T09:00:00.000Z'},
              'listing': {'id': 'l1', 'status': 'VERIFIED_WORKING', 'reliability_score': 0.9},
              'backupRouting': null,
            }, 201);
      case 'POST /api/bookings':
        bookCalls++;
        lastBookBody = jsonDecode(r.body) as Map<String, dynamic>;
        if (bookGate != null) await bookGate!.future;
        return onBook?.call(r) ?? jsonResponse({'booking': bookingJson(amountPaise: bookAmountPaise)}, 201);
    }
    if (r.method == 'POST' && r.url.path.endsWith('/driver-paid')) {
      return jsonResponse({'booking': driverPaidBooking});
    }
    if (r.method == 'GET' && r.url.path.startsWith('/api/listings/') && listing != null) {
      return jsonResponse({...listing!, 'reports': reports});
    }
    return jsonResponse({'error': 'not_found'}, 404);
  }
}
