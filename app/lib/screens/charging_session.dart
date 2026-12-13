import 'dart:async';

import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api/api_client.dart';
import '../api/models.dart';
import '../auth/session.dart';
import '../notify/notifier.dart';
import '../strings.dart';
import '../util/estimate.dart';
import '../widgets/contact_host.dart';

/// A live charging timer for one booking: countdown ring, energy added so far, and the host's number if the socket fails.
/// Opening it starts the countdown in the notification shade, so the driver can lock the phone and walk away.
class ChargingSessionScreen extends StatefulWidget {
  const ChargingSessionScreen({
    super.key,
    required this.api,
    required this.session,
    required this.booking,
    required this.launch,
    this.now = DateTime.now,
  });

  final ApiClient api;
  final Session session;
  final Booking booking;
  final Future<bool> Function(Uri) launch;
  final DateTime Function() now;

  @override
  State<ChargingSessionScreen> createState() => _ChargingSessionScreenState();
}

class _ChargingSessionScreenState extends State<ChargingSessionScreen> {
  Timer? _tick;
  Vehicle? _vehicle;

  Booking get _b => widget.booking;

  @override
  void initState() {
    super.initState();
    _tick = Timer.periodic(const Duration(seconds: 1), (_) => setState(() {}));
    Notifier.instance.startChargingTimer(bookingId: _b.id, place: _b.listingTitle, endsAt: _b.endAt);
    _loadVehicle();
  }

  @override
  void dispose() {
    _tick?.cancel();
    super.dispose();
  }

  Future<void> _loadVehicle() async {
    final model = widget.session.profile?.evModel;
    if (model == null || model.isEmpty) return;
    try {
      final v = (await widget.api.vehicles()).where((v) => v.modelName == model).firstOrNull;
      if (mounted) setState(() => _vehicle = v);
    } on Object {
      // Energy figures are extra; the timer works without them.
    }
  }

  Future<void> _stop() async {
    await Notifier.instance.stopChargingTimer(_b.id);
    if (mounted) Navigator.pop(context);
  }

  static String _clock(Duration d) {
    final h = d.inHours, m = d.inMinutes % 60, s = d.inSeconds % 60;
    String two(int n) => n.toString().padLeft(2, '0');
    return h > 0 ? '$h:${two(m)}:${two(s)}' : '${two(m)}:${two(s)}';
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final now = widget.now();
    final total = _b.endAt.difference(_b.startAt);
    final started = !now.isBefore(_b.startAt);
    final over = !now.isBefore(_b.endAt);
    final elapsed = started ? (over ? total : now.difference(_b.startAt)) : Duration.zero;
    final left = over ? Duration.zero : _b.endAt.difference(started ? now : _b.startAt);
    final progress = total.inSeconds == 0 ? 1.0 : elapsed.inSeconds / total.inSeconds;
    final est = _vehicle == null ? null : chargeEstimate(_vehicle!, elapsed.inSeconds / 3600);

    return Scaffold(
      appBar: AppBar(title: const Text(Strings.chargingTitle)),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
        children: [
          Text(_b.listingTitle, style: theme.textTheme.headlineSmall),
          Text(
            '${DateFormat('h:mm a').format(_b.startAt.toLocal())} – ${DateFormat('h:mm a').format(_b.endAt.toLocal())}',
            style: theme.textTheme.bodyLarge?.copyWith(color: scheme.onSurfaceVariant),
          ),
          const SizedBox(height: 28),
          Center(
            child: SizedBox(
              width: 260,
              height: 260,
              child: Stack(fit: StackFit.expand, children: [
                CircularProgressIndicator(
                  value: progress,
                  strokeWidth: 16,
                  backgroundColor: scheme.surfaceContainerHigh,
                  strokeCap: StrokeCap.round,
                ),
                Center(
                  child: Column(mainAxisSize: MainAxisSize.min, children: [
                    Icon(over ? Icons.power_off : Icons.bolt, color: scheme.primary, size: 36),
                    Text(
                      _clock(left),
                      key: const Key('time-left'),
                      style: theme.textTheme.displaySmall?.copyWith(fontWeight: FontWeight.w800, fontFeatures: const [FontFeature.tabularFigures()]),
                    ),
                    Text(
                      over ? Strings.timeUp : (started ? Strings.timeLeft : Strings.startsIn),
                      style: theme.textTheme.titleSmall?.copyWith(color: scheme.onSurfaceVariant),
                    ),
                  ]),
                ),
              ]),
            ),
          ),
          const SizedBox(height: 28),
          if (est != null)
            Row(children: [
              _Tile(value: '${est.kwh.toStringAsFixed(1)} kWh', label: Strings.energyAdded),
              const SizedBox(width: 8),
              _Tile(value: '+${est.batteryPercent.round()}%', label: Strings.batteryAdded),
              const SizedBox(width: 8),
              _Tile(value: '+${est.rangeKm.round()} km', label: Strings.rangeAdded),
            ])
          else
            Text(Strings.setEvForEstimate, textAlign: TextAlign.center, style: theme.textTheme.bodyMedium?.copyWith(color: scheme.onSurfaceVariant)),
          const SizedBox(height: 20),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Row(children: [
                  Icon(Icons.power_off_outlined, color: scheme.error),
                  const SizedBox(width: 8),
                  Text(Strings.socketNotWorking, style: theme.textTheme.titleMedium),
                ]),
                const SizedBox(height: 4),
                Text(Strings.socketHelp, style: theme.textTheme.bodyMedium?.copyWith(color: scheme.onSurfaceVariant)),
                const SizedBox(height: 12),
                if (_b.hostPhone != null)
                  ContactHost(phone: _b.hostPhone!, launch: widget.launch, message: Strings.whatsAppSocketDown(_b.listingTitle))
                else
                  const Text(Strings.noHostPhone),
              ]),
            ),
          ),
          const SizedBox(height: 20),
          OutlinedButton.icon(
            key: const Key('stop-timer'),
            onPressed: _stop,
            icon: const Icon(Icons.stop_circle_outlined),
            label: const Text(Strings.stopTimer),
          ),
        ],
      ),
    );
  }
}

class _Tile extends StatelessWidget {
  const _Tile({required this.value, required this.label});

  final String value;
  final String label;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Expanded(
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 8),
        decoration: BoxDecoration(color: theme.colorScheme.surfaceContainer, borderRadius: BorderRadius.circular(18)),
        child: Column(children: [
          Text(value, style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800)),
          Text(label, textAlign: TextAlign.center, style: theme.textTheme.labelSmall?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
        ]),
      ),
    );
  }
}
