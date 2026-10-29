import 'package:amppark/api/models.dart';
import 'package:flutter_test/flutter_test.dart';


const listingJson = {
  'id': 'lst-blr-01',
  'title': 'EcoDrive Fast Socket & Gated Driveway',
  'address': '14th Main, Indiranagar, Bengaluru',
  'latitude': 12.9719,
  'longitude': 77.6412,
  'services_offered': 'PARKING_AND_CHARGING',
  'charging_price_per_hr': 3500,
  'parking_price_per_hr': 2500,
  'socket_type': '16A Heavy Duty Commando',
  'status': 'VERIFIED_WORKING',
  'verification_badge': 'COMMUNITY_VERIFIED',
  'reliability_score': 0.98,
  'photo_url': null,
  'available': true,
  'last_pinged_at': '2026-10-29T08:00:00.000Z',
  'created_at': '2026-09-29T12:00:00.000Z',
  'host': {'id': 'usr-host-01'},
  'amenities': ['CCTV', 'Restroom'],
};

const bookingJson = {
  'id': 'bk-1234567890',
  'listing_id': 'lst-blr-01',
  'listing_title': 'EcoDrive',
  'listing_address': '14th Main',
  'latitude': 12.9719,
  'longitude': 77.6412,
  'service_selected': 'PARKING_AND_CHARGING',
  'start_at': '2026-10-30T04:30:00.000Z',
  'end_at': '2026-10-30T05:30:00.000Z',
  'duration_hours': 1,
  'vehicle_reg': 'KA01EV1234',
  'amount_paise': 6000,
  'paid_confirmed_at': null,
  'status': 'CONFIRMED',
  'payment': {
    'method': 'UPI_DIRECT',
    'payee_vpa': 'ganesh@okaxis',
    'payee_name': 'Sri Ganesh',
    'amount_paise': 6000,
    'note': 'AMPPARK-567890',
  },
  'host_phone': '9876543210',
};

void main() {
  overnightModelTests();

  test('Listing parses the API shape, ignoring unknown keys', () {
    final l = Listing.fromJson(listingJson);
    expect(l.id, 'lst-blr-01');
    expect(l.services, ServiceType.both);
    expect(l.chargingPaise, 3500);
    expect(l.parkingPaise, 2500);
    expect(l.reliabilityScore, 0.98);
    expect(l.photoUrl, isNull);
    expect(l.distanceKm, isNull);
    expect(l.landmark, isNull);
    expect(l.hostId, 'usr-host-01');
    expect(l.lastPingedAt, DateTime.utc(2026, 10, 29, 8));
    expect(l.available, isTrue);
  });

  test('Listing knows whether the host confirmed the safety checks', () {
    expect(Listing.fromJson(listingJson).safetyConfirmed, isFalse);
    expect(Listing.fromJson({...listingJson, 'attest_safety': true}).safetyConfirmed, isTrue);
  });

  test('Listing reads the optional distance and landmark', () {
    final l = Listing.fromJson({...listingJson, 'distance_km': 4.2, 'landmark': 'Opp. KMF dairy', 'latitude': 13});
    expect(l.distanceKm, 4.2);
    expect(l.landmark, 'Opp. KMF dairy');
    expect(l.latitude, 13.0);
  });

  test('ListingDetail adds the recent reports', () {
    final d = ListingDetail.fromJson({
      ...listingJson,
      'reports': [
        {'report_type': 'WORKING', 'comment': 'all good', 'created_at': '2026-10-29T09:00:00.000Z'},
      ],
    });
    expect(d.listing.id, 'lst-blr-01');
    expect(d.reports.single.type, ReportType.working);
    expect(d.reports.single.comment, 'all good');
  });

  test('Booking parses with a payment block', () {
    final b = Booking.fromJson(bookingJson);
    expect(b.amountPaise, 6000);
    expect(b.service, ServiceType.both);
    expect(b.startAt, DateTime.utc(2026, 10, 30, 4, 30));
    expect(b.durationHours, 1.0);
    expect(b.payment!.payeeVpa, 'ganesh@okaxis');
    expect(b.payment!.note, 'AMPPARK-567890');
    expect(b.hostPhone, '9876543210');
    expect(b.paidConfirmedAt, isNull);
  });

  test('Booking parses when the host has no UPI ID or name (the payment block is there, the payee is not)', () {
    final payment = {...(bookingJson['payment']! as Map<String, dynamic>), 'payee_vpa': null, 'payee_name': null};
    final b = Booking.fromJson({...bookingJson, 'payment': payment});
    expect(b.payment, isNotNull);
    expect(b.payment!.payeeVpa, isNull);
    expect(b.payment!.amountPaise, 6000);
  });

  test('Booking parses with no payment (cancelled)', () {
    final b = Booking.fromJson({...bookingJson, 'payment': null, 'host_phone': null, 'status': 'CANCELLED'});
    expect(b.payment, isNull);
    expect(b.hostPhone, isNull);
    expect(b.status, 'CANCELLED');
  });

  test('HostBooking, Profile, Vehicle, Upload and PriceQuote parse', () {
    final hb = HostBooking.fromJson({
      'id': 'b1',
      'listing_id': 'l1',
      'listing_title': 'T',
      'start_at': '2026-10-30T04:30:00.000Z',
      'end_at': '2026-10-30T05:30:00.000Z',
      'service_selected': 'CHARGING_ONLY',
      'vehicle_reg': null,
      'amount_paise': 4000,
      'status': 'CONFIRMED',
      'paid_confirmed_at': '2026-10-30T05:00:00.000Z',
    });
    expect(hb.service, ServiceType.charging);
    expect(hb.vehicleReg, isNull);
    expect(hb.paidConfirmedAt, DateTime.utc(2026, 10, 30, 5));

    final p = Profile.fromJson({
      'id': 'u1',
      'email': 'a@b.c',
      'full_name': null,
      'phone': null,
      'ev_model': 'Ola S1 Pro',
      'vehicle_reg': null,
      'upi_id': null,
    });
    expect(p.evModel, 'Ola S1 Pro');
    expect(p.fullName, isNull);

    final v = Vehicle.fromJson({
      'id': 'ola-s1-pro-gen2',
      'category': '2W Scooter / Bike',
      'brand': 'Ola Electric',
      'modelName': 'Ola S1 Pro Gen 2 (4.0 kWh)',
      'batteryCapacityKwh': 4.0,
      'usableCapacityKwh': 3.8,
      'socket15aMaxKw': 1.0,
      'avgEfficiencyWhPerKm': 32,
      'realWorldRangeKm': 135,
    });
    expect(v.avgEfficiencyWhPerKm, 32.0);
    expect(v.socket15aMaxKw, 1.0);

    final u = Upload.fromJson({
      'upload_url': 'https://r2.example/x',
      'public_url': 'https://cdn.example/uploads/u/x.jpg',
      'key': 'uploads/u/x.jpg',
      'expires_in': 300,
    });
    expect(u.publicUrl, 'https://cdn.example/uploads/u/x.jpg');

    final q = PriceQuote.fromJson({
      'finalRecommendedPricePaise': 4500,
      'surgeFactor': 1.5,
      'scarcityMultiplier': 1.0,
      'scarcityReason': 'Dense',
    });
    expect(q.paise, 4500);
  });

  test('ReportResult reads the listing state', () {
    final r = ReportResult.fromJson({
      'report': {'id': 'r1', 'report_type': 'POWER_CUT', 'created_at': '2026-10-29T09:00:00.000Z'},
      'listing': {'id': 'l1', 'status': 'POWER_OUTAGE', 'reliability_score': 0},
      'backupRouting': {'anything': true},
    });
    expect(r.listingStatus, 'POWER_OUTAGE');
    expect(r.reliabilityScore, 0.0);
  });

  test('enums map to the API values both ways', () {
    for (final s in ServiceType.values) {
      expect(ServiceType.fromApi(s.apiValue), s);
    }
    expect(ServiceType.charging.apiValue, 'CHARGING_ONLY');
    expect(ServiceType.parking.apiValue, 'PARKING_ONLY');
    expect(ServiceType.both.apiValue, 'PARKING_AND_CHARGING');
    expect(
      ReportType.values.map((t) => t.apiValue),
      ['WORKING', 'OCCUPIED', 'POWER_CUT', 'BROKEN_SOCKET', 'PHANTOM_STATION'],
    );
  });

  test('ListingDraft omits the price of a service it does not offer', () {
    final draft = ListingDraft(
      title: 'Bay',
      latitude: 12.5,
      longitude: 77.1,
      services: ServiceType.parking,
      chargingPaise: 4000,
      parkingPaise: 2000,
      photoUrl: 'https://cdn.example/a.jpg',
      upiId: 'a@okaxis',
      attestConnection: true,
      attestSafety: true,
    );
    final json = draft.toJson();
    expect(json['services_offered'], 'PARKING_ONLY');
    expect(json['parking_price_per_hr'], 2000);
    expect(json.containsKey('charging_price_per_hr'), isFalse);
    expect(json['attest_connection'], isTrue);
    expect(json.containsKey('phone'), isFalse);
  });
}

void overnightModelTests() {
  test('Listing reads the overnight pass price and defaults to none', () {
    expect(Listing.fromJson(listingJson).overnightPaise, 0);
    expect(Listing.fromJson({...listingJson, 'overnight_price_per_night': 25000}).overnightPaise, 25000);
  });

  test('the overnight service maps to OVERNIGHT and bundles both services', () {
    expect(ServiceType.overnight.apiValue, 'OVERNIGHT');
    expect(ServiceType.fromApi('OVERNIGHT'), ServiceType.overnight);
    expect(ServiceType.overnight.offersCharging, isTrue);
    expect(ServiceType.overnight.offersParking, isTrue);
  });

  test('ListingDraft sends the pass price only for a place offering both services', () {
    ListingDraft draft(ServiceType s, int overnight) => ListingDraft(
          title: 'T', latitude: 12.5, longitude: 77.1, services: s, chargingPaise: 4000, parkingPaise: 2000, overnightPaise: overnight,
          photoUrl: 'https://cdn.example/a.jpg', upiId: 'a@okaxis', attestConnection: true, attestSafety: true,
        );
    expect(draft(ServiceType.both, 25000).toJson()['overnight_price_per_night'], 25000);
    expect(draft(ServiceType.both, 0).toJson().containsKey('overnight_price_per_night'), isFalse);
    expect(draft(ServiceType.parking, 25000).toJson().containsKey('overnight_price_per_night'), isFalse);
    expect(draft(ServiceType.charging, 25000).toJson().containsKey('overnight_price_per_night'), isFalse);
  });
}
