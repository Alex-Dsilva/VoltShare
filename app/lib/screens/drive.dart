import 'dart:async';

import 'package:flutter/material.dart';

import '../api/api_client.dart';
import '../api/models.dart';
import '../auth/session.dart';
import '../range/range_model.dart';
import '../range/range_store.dart';
import '../strings.dart';
import '../util/geo.dart';
import '../util/location.dart';
import '../util/service_icons.dart';

/// The range learner: your real range now, and a drive logger that teaches it how your EV actually behaves.
///
/// Set the battery % from your dashboard, start a drive, and update the % as it drops. The app measures the
/// distance by GPS, so after a few km it knows what 1% really gets you today, in this mode, with this load.
class DriveScreen extends StatefulWidget {
  const DriveScreen({super.key, required this.api, required this.session, required this.location, this.openStore = RangeStore.open});

  final ApiClient api;
  final Session session;
  final LocationService location;
  final Future<RangeStore> Function() openStore;

  @override
  State<DriveScreen> createState() => _DriveScreenState();
}

class _DriveScreenState extends State<DriveScreen> {
  RangeStore? _store;
  List<Vehicle> _vehicles = const [];
  Vehicle? _vehicle;
  DriveMode _mode = DriveMode.normal;
  double _soc = 80;
  Map<DriveMode, CrowdFigure> _crowd = const {};
  List<Trip> _history = const [];
  String? _error;

  // While driving.
  StreamSubscription<GpsFix>? _sub;
  DistanceMeter? _meter;
  double _startSoc = 0;
  DateTime? _startedAt;

  bool get _driving => _meter != null;
  double get _km => (_meter?.metres ?? 0) / 1000;
  double get _used => _startSoc - _soc;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _sub?.cancel();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final store = await widget.openStore();
      final vehicles = await widget.api.vehicles();
      final saved = widget.session.profile?.evModel;
      if (!mounted) return;
      setState(() {
        _store = store;
        _mode = store.mode;
        _soc = store.lastSoc?.soc ?? _soc;
        _vehicles = vehicles;
        _vehicle = vehicles.where((v) => v.modelName == saved).firstOrNull;
        _error = null;
      });
      _refreshData();
    } on Object {
      if (mounted) setState(() => _error = Strings.driveLoadFailed);
    }
  }

  Future<void> _refreshData() async {
    final v = _vehicle, store = _store;
    if (v == null || store == null) return;
    setState(() => _history = store.trips(v.modelName));
    try {
      final crowd = await widget.api.crowdRange(v.modelName);
      if (mounted) setState(() => _crowd = crowd);
    } on Object {
      // Offline: the estimate still uses the rated figure and this phone's drives.
    }
  }

  Future<void> _pickVehicle(Vehicle v) async {
    setState(() {
      _vehicle = v;
      _crowd = const {};
    });
    _refreshData();
    try {
      widget.session.updateProfile(await widget.api.updateMe(evModel: v.modelName));
    } on Object {
      // Remembered for this screen; the profile catches up next time.
    }
  }

  void _setSoc(double v) {
    final soc = v.clamp(0, 100).roundToDouble();
    if (_driving && soc > _startSoc) return; // the battery does not fill up while driving
    setState(() => _soc = soc);
    _store?.setLastSoc(soc);
  }

  void _setMode(DriveMode m) {
    setState(() => _mode = m);
    _store?.setMode(m);
  }

  void _start() {
    final meter = DistanceMeter();
    setState(() {
      _meter = meter;
      _startSoc = _soc;
      _startedAt = DateTime.now();
    });
    _sub = widget.location.track(purpose: Strings.loggingDrive).listen(
      (f) {
        if (meter.add(f.at, accuracyM: f.accuracyM, at: f.time)) setState(() {});
      },
      onError: (_) {
        _stopTracking();
        if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text(Strings.navNoLocation)));
      },
    );
  }

  void _stopTracking() {
    _sub?.cancel();
    _sub = null;
    setState(() => _meter = null);
  }

  Future<void> _end() async {
    final v = _vehicle!, store = _store!;
    final trip = Trip(at: _startedAt ?? DateTime.now(), evModel: v.modelName, mode: _mode, km: _km, socUsed: _used);
    _stopTracking();
    if (!trip.usable) {
      _snack(Strings.driveTooShort);
      return;
    }
    await store.addTrip(trip);
    _refreshData();
    _snack(Strings.driveSaved(trip.km.toStringAsFixed(1), trip.socUsed.round()));
    var consent = store.shareConsent;
    if (consent == null && mounted) {
      consent = await showDialog<bool>(
            context: context,
            builder: (c) => AlertDialog(
              title: const Text(Strings.shareTitle),
              content: const Text(Strings.shareBody),
              actions: [
                TextButton(onPressed: () => Navigator.pop(c, false), child: const Text(Strings.shareNo)),
                FilledButton(onPressed: () => Navigator.pop(c, true), child: const Text(Strings.shareYes)),
              ],
            ),
          ) ??
          false;
      await store.setShareConsent(consent);
    }
    if (consent == true) {
      try {
        await widget.api.shareTrip(evModel: trip.evModel, mode: trip.mode, km: trip.km, socUsed: trip.socUsed);
      } on Object {
        // Kept on the phone either way.
      }
    }
  }

  void _snack(String text) {
    if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return SafeArea(
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
        children: [
          Padding(
            padding: const EdgeInsets.only(left: 4, bottom: 12),
            child: Text(Strings.driveTitle, style: theme.textTheme.headlineSmall),
          ),
          if (_error != null)
            Card(
              child: ListTile(
                title: Text(_error!),
                trailing: TextButton(onPressed: _load, child: const Text(Strings.retry)),
              ),
            )
          else if (_store == null)
            const Padding(padding: EdgeInsets.all(48), child: Center(child: CircularProgressIndicator()))
          else ...[
            _vehiclePicker(theme),
            const SizedBox(height: 12),
            if (_vehicle != null) ..._body(theme),
          ],
        ],
      ),
    );
  }

  Widget _vehiclePicker(ThemeData theme) => DropdownMenu<Vehicle>(
        key: const Key('vehicle-picker'),
        expandedInsets: EdgeInsets.zero,
        enabled: !_driving,
        initialSelection: _vehicle,
        label: const Text(Strings.yourEv),
        leadingIcon: _vehicle == null ? const Icon(Icons.electric_car) : Icon(vehicleIcon(_vehicle!.category)),
        menuHeight: 400,
        dropdownMenuEntries: [for (final v in _vehicles) DropdownMenuEntry(value: v, label: v.modelName)],
        onSelected: (v) => v == null ? null : _pickVehicle(v),
      );

  List<Widget> _body(ThemeData theme) {
    final scheme = theme.colorScheme;
    final v = _vehicle!;
    final est = estimateRange(
      ratedRangeKm: v.realWorldRangeKm,
      mode: _mode,
      history: _history,
      crowd: _crowd[_mode],
      thisDriveKm: _driving ? _km : null,
      thisDriveSocUsed: _driving ? _used : null,
    );
    final rated = v.realWorldRangeKm / 100 * _mode.ratedFactor * _soc;
    final range = est.rangeKm(_soc), safe = est.safeKm(_soc), high = range * (1 + est.uncertainty);
    final crowd = _crowd[_mode];
    final basis = switch (est.basis) {
      RangeBasis.thisDrive => Strings.basisThisDrive,
      RangeBasis.yourDrives => Strings.basisYourDrives(_history.where((t) => t.usable).length),
      RangeBasis.crowd => Strings.basisCrowd(crowd?.trips ?? 0),
      RangeBasis.rated => Strings.basisRated,
    };

    return [
      SegmentedButton<DriveMode>(
        key: const Key('drive-mode'),
        segments: [
          for (final m in DriveMode.values)
            ButtonSegment(
              value: m,
              label: Text(m.label),
              icon: Icon(switch (m) { DriveMode.eco => Icons.eco, DriveMode.normal => Icons.speed, DriveMode.sport => Icons.local_fire_department }),
            ),
        ],
        selected: {_mode},
        onSelectionChanged: _driving ? null : (s) => _setMode(s.first),
        showSelectedIcon: false,
      ),
      const SizedBox(height: 16),
      // The answer.
      Container(
        padding: const EdgeInsets.all(20),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(28),
          gradient: LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [scheme.primaryContainer, scheme.surfaceContainerLow],
          ),
          border: Border.all(color: scheme.outlineVariant),
        ),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(Strings.realRange, style: theme.textTheme.titleSmall?.copyWith(color: scheme.onPrimaryContainer)),
          Row(crossAxisAlignment: CrossAxisAlignment.baseline, textBaseline: TextBaseline.alphabetic, children: [
            Text('${range.round()}', key: const Key('real-range'), style: theme.textTheme.displayLarge?.copyWith(fontWeight: FontWeight.w900, letterSpacing: -2)),
            const SizedBox(width: 6),
            Text('km', style: theme.textTheme.headlineSmall),
          ]),
          Text(Strings.rangeBand(safe.round(), high.round()), style: theme.textTheme.titleMedium),
          const SizedBox(height: 4),
          Text(basis, style: theme.textTheme.bodyMedium?.copyWith(color: scheme.onSurfaceVariant)),
          if ((rated - range).abs() >= 5) ...[
            const SizedBox(height: 10),
            Row(children: [
              Icon(rated > range ? Icons.trending_down : Icons.trending_up, size: 18, color: rated > range ? scheme.error : scheme.primary),
              const SizedBox(width: 6),
              Expanded(child: Text(Strings.vsRated(rated.round()), style: theme.textTheme.bodyMedium)),
            ]),
          ],
        ]),
      ),
      const SizedBox(height: 16),
      // Battery now.
      Card(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
          child: Column(children: [
            Row(children: [
              Text(Strings.batteryNow, style: theme.textTheme.titleMedium),
              const Spacer(),
              IconButton.filledTonal(key: const Key('soc-minus'), onPressed: () => _setSoc(_soc - 1), icon: const Icon(Icons.remove)),
              SizedBox(
                width: 76,
                child: Text('${_soc.round()}%', key: const Key('soc'), textAlign: TextAlign.center, style: theme.textTheme.headlineSmall),
              ),
              IconButton.filledTonal(key: const Key('soc-plus'), onPressed: () => _setSoc(_soc + 1), icon: const Icon(Icons.add)),
            ]),
            Slider(value: _soc, min: 0, max: 100, divisions: 100, label: '${_soc.round()}%', onChanged: _setSoc),
            if (_driving) Text(Strings.updateSocHint, style: theme.textTheme.bodySmall, textAlign: TextAlign.center),
          ]),
        ),
      ),
      const SizedBox(height: 12),
      if (_driving)
        Card(
          color: scheme.secondaryContainer,
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Row(children: [
              _Stat(value: _km.toStringAsFixed(1), label: Strings.kmDriven),
              _Stat(value: '${_used.round()}%', label: Strings.batteryUsed),
              _Stat(value: _used >= 1 ? (_km / _used).toStringAsFixed(2) : '–', label: Strings.kmPerPercent),
            ]),
          ),
        ),
      const SizedBox(height: 12),
      _driving
          ? FilledButton.icon(
              key: const Key('end-drive'),
              style: FilledButton.styleFrom(backgroundColor: scheme.error, foregroundColor: scheme.onError),
              onPressed: _end,
              icon: const Icon(Icons.stop),
              label: const Text(Strings.endDrive),
            )
          : FilledButton.icon(key: const Key('start-drive'), onPressed: _start, icon: const Icon(Icons.play_arrow), label: const Text(Strings.startDrive)),
      if (!_driving) ...[
        const SizedBox(height: 8),
        Text(Strings.driveHowTo, style: theme.textTheme.bodySmall?.copyWith(color: scheme.onSurfaceVariant), textAlign: TextAlign.center),
      ],
      if (_history.isNotEmpty) ...[
        const SizedBox(height: 24),
        Text(Strings.recentDrives, style: theme.textTheme.titleMedium),
        const SizedBox(height: 4),
        for (final t in _history.reversed.take(5))
          ListTile(
            contentPadding: EdgeInsets.zero,
            leading: CircleAvatar(backgroundColor: scheme.surfaceContainerHigh, child: Text(t.mode.label[0])),
            title: Text('${t.km.toStringAsFixed(1)} km on ${t.socUsed.round()}%'),
            subtitle: Text('${t.mode.label} · ${Strings.fullChargeKm((t.kmPerPercent * 100).round())}'),
          ),
      ],
    ];
  }
}

class _Stat extends StatelessWidget {
  const _Stat({required this.value, required this.label});

  final String value;
  final String label;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Expanded(
      child: Column(children: [
        Text(value, style: theme.textTheme.headlineSmall?.copyWith(color: theme.colorScheme.onSecondaryContainer)),
        Text(label, style: theme.textTheme.labelMedium?.copyWith(color: theme.colorScheme.onSecondaryContainer)),
      ]),
    );
  }
}
