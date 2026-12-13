import 'dart:async';
import 'dart:convert';
import 'dart:io' show SocketException;
import 'dart:typed_data';

import 'package:http/http.dart' as http;

import '../range/range_model.dart';
import 'models.dart';

/// Where the client gets its auth headers (Firebase token, or the dev stub).
abstract class TokenSource {
  Future<Map<String, String>> authHeaders();
}

class ApiException implements Exception {
  ApiException({required this.status, required this.code, this.message});

  final int status;
  final String code;
  final String? message;

  @override
  String toString() => 'ApiException($status, $code${message == null ? '' : ': $message'})';
}

const _weekdays = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];

class ApiClient {
  ApiClient({
    required this.baseUrl,
    required this.auth,
    http.Client? client,
    this.timeout = const Duration(seconds: 15),
  }) : _http = client ?? http.Client();

  final String baseUrl;
  final TokenSource auth;
  final Duration timeout;
  final http.Client _http;

  /// Called once for every 401, so the session can sign the user out.
  void Function()? onUnauthorized;

  Future<dynamic> _send(String method, String path, {Map<String, String>? query, Map<String, dynamic>? body}) async {
    final uri = Uri.parse(baseUrl).replace(path: path, queryParameters: (query == null || query.isEmpty) ? null : query);
    final headers = {'content-type': 'application/json', ...await auth.authHeaders()};

    Future<http.Response> once() {
      final request = http.Request(method, uri)..headers.addAll(headers);
      if (body != null) request.body = jsonEncode(body);
      return _http.send(request).then(http.Response.fromStream).timeout(timeout);
    }

    http.Response response;
    try {
      response = await once();
    } on Object catch (e) {
      // Only reads are retried: repeating a POST could book or report twice.
      if (method == 'GET' && (e is http.ClientException || e is SocketException)) {
        response = await once();
      } else {
        rethrow;
      }
    }

    if (response.statusCode == 401) onUnauthorized?.call();
    if (response.statusCode < 200 || response.statusCode >= 300) throw _error(response);
    if (response.bodyBytes.isEmpty) return null;
    return jsonDecode(utf8.decode(response.bodyBytes));
  }

  ApiException _error(http.Response response) {
    try {
      final j = jsonDecode(utf8.decode(response.bodyBytes)) as Map<String, dynamic>;
      return ApiException(status: response.statusCode, code: (j['error'] as String?) ?? 'unknown', message: j['message'] as String?);
    } on Object {
      return ApiException(status: response.statusCode, code: 'unknown');
    }
  }

  static String _num(double v) => v == v.roundToDouble() ? v.toInt().toString() : v.toString();

  Map<String, dynamic> _map(dynamic v) => v as Map<String, dynamic>;

  // ---- discovery ----

  Future<List<Listing>> listings({
    double? lat,
    double? lng,
    double radiusKm = 25,
    ServiceType? service,
    bool includeFlagged = false,
  }) async {
    final located = lat != null && lng != null;
    final json = _map(await _send('GET', '/api/listings', query: {
      if (located) 'lat': _num(lat),
      if (located) 'lng': _num(lng),
      if (located) 'radiusKm': _num(radiusKm),
      'serviceType': ?service?.apiValue,
      if (includeFlagged) 'includeFlagged': 'true',
    }));
    return (json['listings'] as List).map((l) => Listing.fromJson(_map(l))).toList();
  }

  Future<ListingDetail> listing(String id) async => ListingDetail.fromJson(_map(await _send('GET', '/api/listings/$id')));

  // ---- host ----

  Future<Listing> onboard(ListingDraft draft) async =>
      Listing.fromJson(_map(_map(await _send('POST', '/api/hosts/onboard', body: draft.toJson()))['listing']));

  Future<List<Listing>> myListings() async =>
      (_map(await _send('GET', '/api/hosts/listings'))['listings'] as List).map((l) => Listing.fromJson(_map(l))).toList();

  Future<Listing> updateListing(
    String id, {
    bool? available,
    int? chargingPaise,
    int? parkingPaise,
    int? overnightPaise, // 0 switches the overnight pass off
    String? photoUrl,
  }) async {
    final json = _map(await _send('PATCH', '/api/hosts/listings/$id', body: {
      'available': ?available,
      'charging_price_per_hr': ?chargingPaise,
      'parking_price_per_hr': ?parkingPaise,
      'overnight_price_per_night': ?overnightPaise,
      'photo_url': ?photoUrl,
    }));
    return Listing.fromJson(_map(json['listing']));
  }

  Future<Listing> ping(String listingId, {bool socketActive = true}) async {
    final json = _map(await _send('POST', '/api/hosts/ping', body: {'listingId': listingId, 'socketActive': socketActive}));
    return Listing.fromJson(_map(json['listing']));
  }

  Future<List<HostBooking>> hostBookings() async =>
      (_map(await _send('GET', '/api/hosts/bookings'))['bookings'] as List).map((b) => HostBooking.fromJson(_map(b))).toList();

  Future<HostBooking> markPaid(String id) async =>
      HostBooking.fromJson(_map(_map(await _send('POST', '/api/bookings/$id/paid'))['booking']));

  // ---- bookings ----

  Future<Booking> book({
    required String listingId,
    required ServiceType service,
    required DateTime startAt,
    required double hours,
    String? vehicleReg,
  }) async {
    final json = _map(await _send('POST', '/api/bookings', body: {
      'listingId': listingId,
      'service_selected': service.apiValue,
      'start_at': startAt.toUtc().toIso8601String(),
      'duration_hours': hours,
      'vehicle_reg': ?vehicleReg,
    }));
    return Booking.fromJson(_map(json['booking']));
  }

  Future<List<Booking>> myBookings() async =>
      (_map(await _send('GET', '/api/bookings/mine'))['bookings'] as List).map((b) => Booking.fromJson(_map(b))).toList();

  Future<Booking> checkIn(String id) async => Booking.fromJson(_map(_map(await _send('POST', '/api/bookings/$id/check-in'))['booking']));

  /// The driver says they paid; the host still confirms.
  Future<Booking> driverPaid(String id) async =>
      Booking.fromJson(_map(_map(await _send('POST', '/api/bookings/$id/driver-paid'))['booking']));

  /// Works for the driver and the host; the response shapes differ, so nothing is parsed.
  Future<void> cancel(String id) async {
    await _send('POST', '/api/bookings/$id/cancel');
  }

  // ---- reports ----

  Future<ReportResult> report(String listingId, ReportType type, {String? comment}) async {
    final json = _map(await _send('POST', '/api/reports', body: {
      'listingId': listingId,
      'reportType': type.apiValue,
      'comment': ?comment,
    }));
    return ReportResult.fromJson(json);
  }

  // ---- profile ----

  Future<Profile> me() async => Profile.fromJson(_map(await _send('GET', '/api/me')));

  Future<Profile> updateMe({String? fullName, String? phone, String? evModel, String? vehicleReg, String? upiId}) async {
    return Profile.fromJson(_map(await _send('PUT', '/api/me', body: {
      'full_name': ?fullName,
      'phone': ?phone,
      'ev_model': ?evModel,
      'vehicle_reg': ?vehicleReg,
      'upi_id': ?upiId,
    })));
  }

  Future<void> deleteMe() async {
    await _send('DELETE', '/api/me');
  }

  // ---- photos ----

  Future<Upload> presign({required String contentType, required int size}) async =>
      Upload.fromJson(_map(await _send('POST', '/api/uploads/presign', body: {'content_type': contentType, 'size': size})));

  /// Uploads straight to R2 with the presigned URL: no auth header, and the type and length must match what was signed.
  Future<void> putPhoto(Upload upload, Uint8List bytes, String contentType) async {
    final response = await _http
        .put(Uri.parse(upload.uploadUrl), headers: {'content-type': contentType}, body: bytes)
        .timeout(timeout);
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(status: response.statusCode, code: 'upload_failed');
    }
  }

  // ---- range learner ----

  Future<void> shareTrip({required String evModel, required DriveMode mode, required double km, required double socUsed}) async {
    await _send('POST', '/api/range/trips', body: {
      'consent': true,
      'ev_model': evModel,
      'drive_mode': mode.apiValue,
      'distance_km': km,
      'soc_used_percent': socUsed,
    });
  }

  /// Other drivers' figure for this model, by mode.
  Future<Map<DriveMode, CrowdFigure>> crowdRange(String evModel) async {
    final json = _map(await _send('GET', '/api/range/crowd', query: {'ev_model': evModel}));
    return {
      for (final m in json['modes'] as List)
        DriveMode.fromApi(_map(m)['drive_mode'] as String): CrowdFigure(
          trips: (_map(m)['trips'] as num).toInt(),
          km: (_map(m)['km'] as num).toDouble(),
          kmPerPercent: (_map(m)['km_per_percent'] as num).toDouble(),
        ),
    };
  }

  // ---- reference data ----

  Future<List<Vehicle>> vehicles() async =>
      (_map(await _send('GET', '/api/ev/database'))['vehicles'] as List).map((v) => Vehicle.fromJson(_map(v))).toList();

  Future<PriceQuote> priceQuote({required int baseRatePaise, required DateTime when}) async {
    final local = when.toLocal();
    return PriceQuote.fromJson(_map(await _send('POST', '/api/pricing/dynamic-quote', body: {
      'baseRatePaise': baseRatePaise,
      'dayOfWeek': _weekdays[local.weekday - 1],
      'hourOfDay': local.hour,
    })));
  }
}
