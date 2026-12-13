/// The range learner: how far this EV really goes per 1% battery, from what it has actually done.
///
/// The dashboard's guess (e.g. "125 km at 100%") is usually optimistic. Each source of evidence below is
/// a km-per-1% figure with a weight measured in "km of driving it is worth"; the answer is the weighted mean.
library;

enum DriveMode {
  eco('ECO', 'Eco', 1.12),
  normal('NORMAL', 'Normal', 1.0),
  sport('SPORT', 'Sport', 0.82);

  const DriveMode(this.apiValue, this.label, this.ratedFactor);

  final String apiValue;
  final String label;

  /// How the rated figure shifts by mode before any real data exists (typical Indian 2W/4W spread).
  final double ratedFactor;

  static DriveMode fromApi(String? s) => values.firstWhere((m) => m.apiValue == s, orElse: () => normal);
}

class Trip {
  const Trip({required this.at, required this.evModel, required this.mode, required this.km, required this.socUsed});

  factory Trip.fromJson(Map<String, dynamic> j) => Trip(
        at: DateTime.parse(j['at'] as String),
        evModel: j['ev'] as String,
        mode: DriveMode.fromApi(j['mode'] as String?),
        km: (j['km'] as num).toDouble(),
        socUsed: (j['used'] as num).toDouble(),
      );

  final DateTime at;
  final String evModel;
  final DriveMode mode;
  final double km;
  final double socUsed;

  double get kmPerPercent => km / socUsed;

  Map<String, dynamic> toJson() => {'at': at.toIso8601String(), 'ev': evModel, 'mode': mode.apiValue, 'km': km, 'used': socUsed};

  /// Long enough to learn from: a 1% reading step on a short hop would swing the figure wildly.
  bool get usable => km >= 2 && socUsed >= 2 && kmPerPercent >= 0.1 && kmPerPercent <= 10;
}

/// What other drivers of the same model got in one mode (from the server).
class CrowdFigure {
  const CrowdFigure({required this.trips, required this.km, required this.kmPerPercent});

  final int trips;
  final double km;
  final double kmPerPercent;
}

enum RangeBasis { rated, crowd, yourDrives, thisDrive }

class RangeEstimate {
  const RangeEstimate({required this.kmPerPercent, required this.evidenceKm, required this.basis});

  final double kmPerPercent;

  /// How much real driving backs the figure; the band narrows as it grows.
  final double evidenceKm;

  /// The source with the most weight, to tell the driver where the number comes from.
  final RangeBasis basis;

  double rangeKm(double socPercent) => socPercent * kmPerPercent;

  /// ± share of the range: 18% on the rated figure alone, down to about 5% after a few hundred km.
  double get uncertainty => 0.05 + 0.13 / (1 + evidenceKm / 60);

  /// The figure to plan with: the low end of the band.
  double safeKm(double socPercent) => rangeKm(socPercent) * (1 - uncertainty);

  /// Battery % left after [km], or null when the trip would empty it.
  double? socAfter(double socPercent, double km) {
    final left = socPercent - km / kmPerPercent;
    return left < 0 ? null : left;
  }
}

/// Weights, in km of driving each source is worth.
const _ratedWeight = 10.0;
const _crowdShare = 0.25; // other people drive differently: their km count a quarter
const _crowdCap = 200.0;
const _otherModeShare = 0.5; // your drives in another mode still say a lot about your EV
const _thisDriveBoost = 4.0; // today's load, weather and traffic matter most

RangeEstimate estimateRange({
  required double ratedRangeKm,
  required DriveMode mode,
  List<Trip> history = const [],
  CrowdFigure? crowd,
  double? thisDriveKm,
  double? thisDriveSocUsed,
}) {
  final sources = <(RangeBasis, double kmPerPercent, double weight, double evidence)>[
    (RangeBasis.rated, ratedRangeKm / 100 * mode.ratedFactor, _ratedWeight, 0),
  ];
  if (crowd != null && crowd.km > 0 && crowd.kmPerPercent > 0) {
    final w = (crowd.km > _crowdCap ? _crowdCap : crowd.km) * _crowdShare;
    sources.add((RangeBasis.crowd, crowd.kmPerPercent, w, w));
  }
  for (final t in history.where((t) => t.usable)) {
    // Another mode's drive is converted with the same factors the rated figure uses.
    final sameMode = t.mode == mode;
    final value = sameMode ? t.kmPerPercent : t.kmPerPercent / t.mode.ratedFactor * mode.ratedFactor;
    final w = sameMode ? t.km : t.km * _otherModeShare;
    sources.add((RangeBasis.yourDrives, value, w, w));
  }
  final drive = Trip(at: DateTime(0), evModel: '', mode: mode, km: thisDriveKm ?? 0, socUsed: thisDriveSocUsed ?? 0);
  if (drive.usable) {
    final w = drive.km * _thisDriveBoost;
    sources.add((RangeBasis.thisDrive, drive.kmPerPercent, w, drive.km));
  }

  var sum = 0.0, weights = 0.0, evidence = 0.0;
  final byBasis = <RangeBasis, double>{};
  for (final (basis, value, w, e) in sources) {
    sum += value * w;
    weights += w;
    evidence += e;
    byBasis[basis] = (byBasis[basis] ?? 0) + w;
  }
  final top = byBasis.entries.reduce((a, b) => b.value > a.value ? b : a).key;
  return RangeEstimate(kmPerPercent: sum / weights, evidenceKm: evidence, basis: top);
}
