import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

import 'range_model.dart';

/// The range learner's memory on this phone: past drives, the chosen mode, sharing consent, and the last battery %.
class RangeStore {
  RangeStore(this._prefs);

  static Future<RangeStore> open() async => RangeStore(await SharedPreferences.getInstance());

  final SharedPreferences _prefs;
  static const _maxTrips = 300;

  List<Trip> trips(String evModel) {
    try {
      final raw = jsonDecode(_prefs.getString('range.trips') ?? '[]') as List;
      return [for (final j in raw) Trip.fromJson(j as Map<String, dynamic>)].where((t) => t.evModel == evModel).toList();
    } on Object {
      return const []; // a corrupt store is not worth crashing the tab
    }
  }

  Future<void> addTrip(Trip t) async {
    final raw = jsonDecode(_prefs.getString('range.trips') ?? '[]') as List;
    raw.add(t.toJson());
    final kept = raw.length > _maxTrips ? raw.sublist(raw.length - _maxTrips) : raw;
    await _prefs.setString('range.trips', jsonEncode(kept));
  }

  DriveMode get mode => DriveMode.fromApi(_prefs.getString('range.mode'));
  Future<void> setMode(DriveMode m) => _prefs.setString('range.mode', m.apiValue);

  /// null until the driver answers the sharing question.
  bool? get shareConsent => _prefs.getBool('range.share');
  Future<void> setShareConsent(bool v) => _prefs.setBool('range.share', v);

  /// The battery % the driver last entered, so navigation can say what they will arrive with.
  ({double soc, DateTime at})? get lastSoc {
    final soc = _prefs.getDouble('range.soc');
    final at = _prefs.getString('range.socAt');
    if (soc == null || at == null) return null;
    return (soc: soc, at: DateTime.parse(at));
  }

  Future<void> setLastSoc(double soc) async {
    await _prefs.setDouble('range.soc', soc);
    await _prefs.setString('range.socAt', DateTime.now().toIso8601String());
  }
}
