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

  /// What `GET /api/listings/:id` returns; null means 404.
  Map<String, dynamic>? listing;

  ApiClient get api => apiWith(_handle, FakeAuthService());

  Iterable<http.Request> where(String method, String path) => requests.where((r) => r.method == method && r.url.path == path);

  Future<http.Response> _handle(http.Request r) async {
    requests.add(r);
    final key = '${r.method} ${r.url.path}';
    switch (key) {
      case 'GET /api/me':
        return jsonResponse(profile);
      case 'PUT /api/me':
        profile = {...profile, ...jsonDecode(r.body) as Map<String, dynamic>};
        return jsonResponse(profile);
      case 'GET /api/ev/database':
        return jsonResponse({'vehicles': vehicles});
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
    if (r.method == 'GET' && r.url.path.startsWith('/api/listings/') && listing != null) {
      return jsonResponse({...listing!, 'reports': reports});
    }
    return jsonResponse({'error': 'not_found'}, 404);
  }
}
