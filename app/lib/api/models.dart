/// Plain data classes for the API. Money is always integer paise.
library;

enum ServiceType {
  charging('CHARGING_ONLY'),
  parking('PARKING_ONLY'),
  both('PARKING_AND_CHARGING'),

  /// A flat-price pass of 8-12 hours bundling parking and charging. Only bookings use it; a place's
  /// `services_offered` is never this, and its price lives in [Listing.overnightPaise].
  overnight('OVERNIGHT');

  const ServiceType(this.apiValue);
  final String apiValue;

  bool get offersCharging => this != parking;
  bool get offersParking => this != charging;

  static ServiceType fromApi(String value) => values.firstWhere(
        (s) => s.apiValue == value,
        orElse: () => throw FormatException('Unknown service type: $value'),
      );
}

enum ReportType {
  working('WORKING'),
  busy('OCCUPIED'),
  noElectricity('POWER_CUT'),
  brokenSocket('BROKEN_SOCKET'),
  phantom('PHANTOM_STATION');

  const ReportType(this.apiValue);
  final String apiValue;

  static ReportType fromApi(String value) => values.firstWhere(
        (t) => t.apiValue == value,
        orElse: () => throw FormatException('Unknown report type: $value'),
      );
}

DateTime _time(Object? v) => DateTime.parse(v as String);
DateTime? _timeOrNull(Object? v) => v == null ? null : DateTime.parse(v as String);
double _double(Object? v) => (v as num).toDouble();
int _int(Object? v) => (v as num).toInt();
String? _nonEmpty(Object? v) => (v is String && v.isNotEmpty) ? v : null;

class Listing {
  Listing({
    required this.id,
    required this.title,
    required this.address,
    required this.latitude,
    required this.longitude,
    required this.services,
    required this.chargingPaise,
    required this.parkingPaise,
    required this.socketType,
    required this.status,
    required this.verificationBadge,
    required this.reliabilityScore,
    required this.available,
    required this.createdAt,
    required this.hostId,
    this.photoUrl,
    this.lastPingedAt,
    this.landmark,
    this.distanceKm,
    this.safetyConfirmed = false,
    this.overnightPaise = 0,
  });

  factory Listing.fromJson(Map<String, dynamic> j) => Listing(
        id: j['id'] as String,
        title: j['title'] as String,
        address: (j['address'] as String?) ?? '',
        latitude: _double(j['latitude']),
        longitude: _double(j['longitude']),
        services: ServiceType.fromApi(j['services_offered'] as String),
        chargingPaise: _int(j['charging_price_per_hr']),
        parkingPaise: _int(j['parking_price_per_hr']),
        socketType: j['socket_type'] as String,
        status: j['status'] as String,
        verificationBadge: j['verification_badge'] as String,
        reliabilityScore: _double(j['reliability_score']),
        photoUrl: j['photo_url'] as String?,
        available: j['available'] as bool,
        lastPingedAt: _timeOrNull(j['last_pinged_at']),
        createdAt: _time(j['created_at']),
        hostId: (j['host'] as Map<String, dynamic>)['id'] as String,
        landmark: _nonEmpty(j['landmark']),
        distanceKm: j['distance_km'] == null ? null : _double(j['distance_km']),
        safetyConfirmed: j['attest_safety'] == true,
        overnightPaise: j['overnight_price_per_night'] == null ? 0 : _int(j['overnight_price_per_night']),
      );

  final String id;
  final String title;
  final String address;
  final double latitude;
  final double longitude;
  final ServiceType services;
  final int chargingPaise;
  final int parkingPaise;
  final String socketType;
  final String status;
  final String verificationBadge;
  final double reliabilityScore;
  final String? photoUrl;
  final bool available;
  final DateTime? lastPingedAt;
  final DateTime createdAt;
  final String hostId;
  final String? landmark;
  final double? distanceKm;

  /// True when the host ticked the electrical-safety confirmation while listing (seeded demo places never did).
  final bool safetyConfirmed;

  /// Flat price of the overnight pass in paise; 0 when the place does not offer it.
  final int overnightPaise;
}

class ReportEntry {
  ReportEntry({required this.type, required this.createdAt, this.comment});

  factory ReportEntry.fromJson(Map<String, dynamic> j) => ReportEntry(
        type: ReportType.fromApi(j['report_type'] as String),
        comment: _nonEmpty(j['comment']),
        createdAt: _time(j['created_at']),
      );

  final ReportType type;
  final String? comment;
  final DateTime createdAt;
}

class ListingDetail {
  ListingDetail({required this.listing, required this.reports});

  factory ListingDetail.fromJson(Map<String, dynamic> j) => ListingDetail(
        listing: Listing.fromJson(j),
        reports: ((j['reports'] as List?) ?? const [])
            .map((r) => ReportEntry.fromJson(r as Map<String, dynamic>))
            .toList(),
      );

  final Listing listing;
  final List<ReportEntry> reports;
}

class Payment {
  Payment({
    required this.method,
    required this.payeeVpa,
    required this.payeeName,
    required this.amountPaise,
    required this.note,
  });

  factory Payment.fromJson(Map<String, dynamic> j) => Payment(
        method: j['method'] as String,
        payeeVpa: j['payee_vpa'] as String?,
        payeeName: (j['payee_name'] as String?) ?? '',
        amountPaise: _int(j['amount_paise']),
        note: j['note'] as String,
      );

  final String method;

  /// Null when the host never added a UPI ID (or deleted their account): there is nothing to pay to.
  final String? payeeVpa;
  final String payeeName;
  final int amountPaise;
  final String note;
}

class Booking {
  Booking({
    required this.id,
    required this.listingId,
    required this.listingTitle,
    required this.listingAddress,
    required this.latitude,
    required this.longitude,
    required this.service,
    required this.startAt,
    required this.endAt,
    required this.durationHours,
    required this.amountPaise,
    required this.status,
    this.vehicleReg,
    this.paidConfirmedAt,
    this.driverPaidAt,
    this.payment,
    this.hostPhone,
  });

  factory Booking.fromJson(Map<String, dynamic> j) => Booking(
        id: j['id'] as String,
        listingId: j['listing_id'] as String,
        listingTitle: (j['listing_title'] as String?) ?? '',
        listingAddress: (j['listing_address'] as String?) ?? '',
        latitude: _double(j['latitude']),
        longitude: _double(j['longitude']),
        service: ServiceType.fromApi(j['service_selected'] as String),
        startAt: _time(j['start_at']),
        endAt: _time(j['end_at']),
        durationHours: _double(j['duration_hours']),
        vehicleReg: j['vehicle_reg'] as String?,
        amountPaise: _int(j['amount_paise']),
        status: j['status'] as String,
        paidConfirmedAt: _timeOrNull(j['paid_confirmed_at']),
        driverPaidAt: _timeOrNull(j['driver_paid_at']),
        payment: j['payment'] == null ? null : Payment.fromJson(j['payment'] as Map<String, dynamic>),
        hostPhone: j['host_phone'] as String?,
      );

  final String id;
  final String listingId;
  final String listingTitle;
  final String listingAddress;
  final double latitude;
  final double longitude;
  final ServiceType service;
  final DateTime startAt;
  final DateTime endAt;
  final double durationHours;
  final String? vehicleReg;
  final int amountPaise;
  final String status;
  final DateTime? paidConfirmedAt;

  /// When the driver tapped "I've paid"; only the host's [paidConfirmedAt] proves it.
  final DateTime? driverPaidAt;
  final Payment? payment;
  final String? hostPhone;
}

class HostBooking {
  HostBooking({
    required this.id,
    required this.listingId,
    required this.listingTitle,
    required this.startAt,
    required this.endAt,
    required this.service,
    required this.amountPaise,
    required this.status,
    this.vehicleReg,
    this.paidConfirmedAt,
    this.driverPaidAt,
  });

  factory HostBooking.fromJson(Map<String, dynamic> j) => HostBooking(
        id: j['id'] as String,
        listingId: j['listing_id'] as String,
        listingTitle: (j['listing_title'] as String?) ?? '',
        startAt: _time(j['start_at']),
        endAt: _time(j['end_at']),
        service: ServiceType.fromApi(j['service_selected'] as String),
        vehicleReg: j['vehicle_reg'] as String?,
        amountPaise: _int(j['amount_paise']),
        status: j['status'] as String,
        paidConfirmedAt: _timeOrNull(j['paid_confirmed_at']),
        driverPaidAt: _timeOrNull(j['driver_paid_at']),
      );

  final String id;
  final String listingId;
  final String listingTitle;
  final DateTime startAt;
  final DateTime endAt;
  final ServiceType service;
  final String? vehicleReg;
  final int amountPaise;
  final String status;
  final DateTime? paidConfirmedAt;
  final DateTime? driverPaidAt;
}

class Profile {
  Profile({required this.id, this.email, this.fullName, this.phone, this.evModel, this.vehicleReg, this.upiId});

  factory Profile.fromJson(Map<String, dynamic> j) => Profile(
        id: j['id'] as String,
        email: j['email'] as String?,
        fullName: j['full_name'] as String?,
        phone: j['phone'] as String?,
        evModel: j['ev_model'] as String?,
        vehicleReg: j['vehicle_reg'] as String?,
        upiId: j['upi_id'] as String?,
      );

  final String id;
  final String? email;
  final String? fullName;
  final String? phone;
  final String? evModel;
  final String? vehicleReg;
  final String? upiId;
}

class Vehicle {
  Vehicle({
    required this.id,
    required this.category,
    required this.brand,
    required this.modelName,
    required this.batteryCapacityKwh,
    required this.usableCapacityKwh,
    required this.socket15aMaxKw,
    required this.avgEfficiencyWhPerKm,
    required this.realWorldRangeKm,
  });

  factory Vehicle.fromJson(Map<String, dynamic> j) => Vehicle(
        id: j['id'] as String,
        category: j['category'] as String,
        brand: j['brand'] as String,
        modelName: j['modelName'] as String,
        batteryCapacityKwh: _double(j['batteryCapacityKwh']),
        usableCapacityKwh: _double(j['usableCapacityKwh']),
        socket15aMaxKw: _double(j['socket15aMaxKw']),
        avgEfficiencyWhPerKm: _double(j['avgEfficiencyWhPerKm']),
        realWorldRangeKm: _double(j['realWorldRangeKm']),
      );

  final String id;
  final String category;
  final String brand;
  final String modelName;
  final double batteryCapacityKwh;
  final double usableCapacityKwh;
  final double socket15aMaxKw;
  final double avgEfficiencyWhPerKm;
  final double realWorldRangeKm;
}

class Upload {
  Upload({required this.uploadUrl, required this.publicUrl, required this.key, required this.expiresIn});

  factory Upload.fromJson(Map<String, dynamic> j) => Upload(
        uploadUrl: j['upload_url'] as String,
        publicUrl: j['public_url'] as String,
        key: j['key'] as String,
        expiresIn: _int(j['expires_in']),
      );

  final String uploadUrl;
  final String publicUrl;
  final String key;
  final int expiresIn;
}

class PriceQuote {
  PriceQuote({required this.paise, required this.surgeFactor, required this.scarcityMultiplier, required this.scarcityReason});

  factory PriceQuote.fromJson(Map<String, dynamic> j) => PriceQuote(
        paise: _int(j['finalRecommendedPricePaise']),
        surgeFactor: _double(j['surgeFactor']),
        scarcityMultiplier: _double(j['scarcityMultiplier']),
        scarcityReason: (j['scarcityReason'] as String?) ?? '',
      );

  final int paise;
  final double surgeFactor;
  final double scarcityMultiplier;
  final String scarcityReason;
}

class ReportResult {
  ReportResult({required this.listingId, required this.listingStatus, required this.reliabilityScore});

  factory ReportResult.fromJson(Map<String, dynamic> j) {
    final listing = j['listing'] as Map<String, dynamic>;
    return ReportResult(
      listingId: listing['id'] as String,
      listingStatus: listing['status'] as String,
      reliabilityScore: _double(listing['reliability_score']),
    );
  }

  final String listingId;
  final String listingStatus;
  final double reliabilityScore;
}

/// What a host submits to list a place.
class ListingDraft {
  ListingDraft({
    required this.title,
    required this.latitude,
    required this.longitude,
    required this.services,
    required this.chargingPaise,
    required this.parkingPaise,
    required this.photoUrl,
    required this.upiId,
    required this.attestConnection,
    required this.attestSafety,
    this.address = '',
    this.landmark = '',
    this.socketType = '16A Heavy Duty',
    this.phone,
    this.overnightPaise = 0,
  });

  final String title;
  final String address;
  final String landmark;
  final double latitude;
  final double longitude;
  final ServiceType services;
  final int chargingPaise;
  final int parkingPaise;
  final String socketType;
  final String photoUrl;
  final String upiId;
  final String? phone;
  final int overnightPaise;
  final bool attestConnection;
  final bool attestSafety;

  /// The server ignores the price of a service the place does not offer, so it is not sent.
  Map<String, dynamic> toJson() => {
        'title': title,
        if (address.isNotEmpty) 'address': address,
        if (landmark.isNotEmpty) 'landmark': landmark,
        'latitude': latitude,
        'longitude': longitude,
        'services_offered': services.apiValue,
        if (services.offersCharging) 'charging_price_per_hr': chargingPaise,
        if (services.offersParking) 'parking_price_per_hr': parkingPaise,
        // Only a place offering both services can sell the pass.
        if (services == ServiceType.both && overnightPaise > 0) 'overnight_price_per_night': overnightPaise,
        'socket_type': socketType,
        'photo_url': photoUrl,
        'upi_id': upiId,
        if (phone != null && phone!.isNotEmpty) 'phone': phone,
        'attest_connection': attestConnection,
        'attest_safety': attestSafety,
      };
}
