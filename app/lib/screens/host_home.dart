import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api/api_client.dart';
import '../api/models.dart';
import '../strings.dart';
import '../util/badge_style.dart';
import '../util/earnings.dart';
import '../util/errors.dart';
import '../util/location.dart';
import '../util/money.dart';
import '../util/photo_upload.dart';
import '../util/validators.dart';
import 'bookings.dart' show statusLabel;
import 'host_onboarding.dart';
import '../util/service_icons.dart';
import '../widgets/status_chip.dart';
import 'station_card.dart' show ratesText;

const _live = {'CONFIRMED', 'CHECKED_IN', 'COMPLETED'};

/// The host's side: earnings, their places (availability, ping, prices) and the bookings on them.
/// A host with no place yet is taken straight to onboarding.
class HostHomeScreen extends StatefulWidget {
  const HostHomeScreen({
    super.key,
    required this.api,
    required this.location,
    required this.pickPhoto,
    this.now = DateTime.now,
    this.refresh,
    this.pinPicker = mapPinPicker,
  });

  final ApiClient api;
  final LocationService location;
  final Future<PickedPhoto?> Function() pickPhoto;
  final DateTime Function() now;

  /// Reload whenever this notifies (the shell pings it when the Host tab opens).
  final Listenable? refresh;
  final PinPicker pinPicker;

  @override
  State<HostHomeScreen> createState() => _HostHomeScreenState();
}

class _HostHomeScreenState extends State<HostHomeScreen> {
  List<Listing> _listings = const [];
  List<HostBooking> _bookings = const [];
  String? _error;
  bool _loading = true;
  bool _loaded = false; // once true, a failed refresh must not replace the page (it may hold a half-filled form)
  final _busy = <String>{};

  @override
  void initState() {
    super.initState();
    widget.refresh?.addListener(_load);
    _load();
  }

  @override
  void dispose() {
    widget.refresh?.removeListener(_load);
    super.dispose();
  }

  Future<void> _load() async {
    setState(() => _error = null);
    try {
      final results = await Future.wait([widget.api.myListings(), widget.api.hostBookings()]);
      if (!mounted) return;
      setState(() {
        _listings = results[0] as List<Listing>;
        _bookings = results[1] as List<HostBooking>;
        _loaded = true;
      });
    } on Object catch (e) {
      if (!mounted) return;
      if (_loaded) {
        _snack(errorText(e));
      } else {
        setState(() => _error = errorText(e));
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _snack(String text) {
    if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));
  }

  /// Runs [action] once per [id] at a time, so a double tap cannot send it twice.
  Future<void> _once(String id, Future<void> Function() action) async {
    if (!_busy.add(id)) return;
    setState(() {});
    try {
      await action();
    } on Object catch (e) {
      _snack(errorText(e));
    } finally {
      _busy.remove(id);
      if (mounted) setState(() {});
    }
  }

  void _replace(Listing updated) => setState(() => _listings = [for (final l in _listings) l.id == updated.id ? updated : l]);

  Future<void> _setAvailable(Listing l, bool value) =>
      _once(l.id, () async => _replace(await widget.api.updateListing(l.id, available: value)));

  Future<void> _ping(Listing l) => _once('ping-${l.id}', () async => _replace(await widget.api.ping(l.id)));

  Future<void> _editPrices(Listing l) async {
    final result = await showDialog<({int? charging, int? parking, int? overnight})>(
      context: context,
      builder: (_) => _EditPricesDialog(listing: l),
    );
    if (result == null) return;
    await _once(l.id, () async {
      _replace(await widget.api.updateListing(
        l.id,
        chargingPaise: result.charging,
        parkingPaise: result.parking,
        overnightPaise: result.overnight,
      ));
    });
  }

  Future<void> _markReceived(HostBooking b) => _once(b.id, () async {
        final updated = await widget.api.markPaid(b.id);
        setState(() => _bookings = [for (final x in _bookings) x.id == updated.id ? updated : x]);
      });

  Future<void> _cancel(HostBooking b) async {
    final yes = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text(Strings.cancelConfirmTitle),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: const Text(Strings.keepBooking)),
          TextButton(onPressed: () => Navigator.pop(context, true), child: const Text(Strings.yesCancel)),
        ],
      ),
    );
    if (yes != true) return;
    await _once(b.id, () async {
      try {
        await widget.api.cancel(b.id);
      } finally {
        await _load(); // either way, show the server's current state
      }
    });
  }

  void _listAnother() {
    Navigator.of(context).push(MaterialPageRoute<void>(
      builder: (routeContext) => HostOnboardingScreen(
        api: widget.api,
        location: widget.location,
        pickPhoto: widget.pickPhoto,
        pinPicker: widget.pinPicker,
        onDone: (_) {
          Navigator.pop(routeContext);
          _load();
        },
      ),
    ));
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) return const Center(child: CircularProgressIndicator());
    if (_error != null) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(_error!, textAlign: TextAlign.center),
              const SizedBox(height: 12),
              FilledButton.tonal(onPressed: _load, child: const Text(Strings.retry)),
            ],
          ),
        ),
      );
    }
    if (_listings.isEmpty) {
      return HostOnboardingScreen(
        api: widget.api,
        location: widget.location,
        pickPhoto: widget.pickPhoto,
        pinPicker: widget.pinPicker,
        onDone: (_) => _load(),
      );
    }
    final theme = Theme.of(context);
    final money = earnings(_bookings, widget.now());
    return SafeArea(
      child: RefreshIndicator(
        onRefresh: _load,
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.only(bottom: 24),
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 12, 16, 4),
              child: Text(Strings.hostTitle, style: theme.textTheme.headlineSmall),
            ),
            _earningsCard(theme, money),
            for (final l in _listings) _listingCard(theme, l),
            const SectionLabel(Strings.hostBookingsTitle),
            if (_bookings.isEmpty)
              const Padding(padding: EdgeInsets.fromLTRB(16, 4, 16, 8), child: Text(Strings.noHostBookings)),
            for (final b in _bookings) _bookingCard(theme, b),
            Padding(
              padding: const EdgeInsets.all(16),
              child: OutlinedButton.icon(
                key: const Key('list-another'),
                style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(52)),
                onPressed: _listAnother,
                icon: const Icon(Icons.add_business_outlined),
                label: const Text(Strings.listAnotherPlace),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _earningsCard(ThemeData theme, ({int confirmedToday, int awaiting}) money) {
    Widget figure(String label, int paise) => Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(label, style: theme.textTheme.labelLarge?.copyWith(color: theme.colorScheme.onPrimary.withValues(alpha: 0.8))),
              const SizedBox(height: 4),
              Text(rupees(paise), style: theme.textTheme.headlineMedium?.copyWith(color: theme.colorScheme.onPrimary)),
            ],
          ),
        );
    return Card(
      margin: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      color: theme.colorScheme.primary,
      child: Padding(
        padding: const EdgeInsets.all(20),
        child: Row(children: [
          figure(Strings.earningsReceived, money.confirmedToday),
          Container(width: 1, height: 48, margin: const EdgeInsets.only(right: 16), color: theme.colorScheme.onPrimary.withValues(alpha: 0.25)),
          figure(Strings.earningsWaiting, money.awaiting),
        ]),
      ),
    );
  }

  Widget _listingCard(ThemeData theme, Listing l) {
    final badge = badgeStyle(l.verificationBadge);
    final when = l.lastPingedAt == null
        ? Strings.neverChecked
        : Strings.lastChecked(DateFormat('d MMM, h:mm a').format(l.lastPingedAt!.toLocal()));
    return Card(
      margin: const EdgeInsets.symmetric(horizontal: 16, vertical: 7),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 8),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(children: [
              Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(color: theme.colorScheme.primaryContainer, borderRadius: BorderRadius.circular(12)),
                child: Icon(serviceIcon(l.services), size: 24, color: theme.colorScheme.primary),
              ),
              const SizedBox(width: 12),
              Expanded(child: Text(l.title, style: theme.textTheme.titleMedium)),
              StatusChip(badge.label, color: badge.strong ? theme.colorScheme.primary : null),
            ]),
            const SizedBox(height: 12),
            Divider(height: 1, color: theme.colorScheme.outlineVariant),
            const SizedBox(height: 10),
            Text(ratesText(l), style: theme.textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w800)),
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              title: const Text(Strings.availableNow),
              value: l.available,
              onChanged: _busy.contains(l.id) ? null : (v) => _setAvailable(l, v),
            ),
            Row(children: [
              Icon(Icons.wifi_tethering, size: 14, color: theme.colorScheme.onSurfaceVariant),
              const SizedBox(width: 6),
              Text(when, style: theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
            ]),
            const SizedBox(height: 4),
            Wrap(
              spacing: 8,
              children: [
                OutlinedButton(
                  key: Key('ping-${l.id}'),
                  onPressed: _busy.contains('ping-${l.id}') ? null : () => _ping(l),
                  child: const Text(Strings.pingNow),
                ),
                TextButton(key: Key('edit-prices-${l.id}'), onPressed: () => _editPrices(l), child: const Text(Strings.editPrices)),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _bookingCard(ThemeData theme, HostBooking b) {
    final paid = b.paidConfirmedAt != null;
    final live = _live.contains(b.status);
    final when = DateFormat('EEE d MMM, h:mm a').format(b.startAt.toLocal());
    final service = switch (b.service) {
      ServiceType.both => Strings.serviceBoth,
      ServiceType.charging => Strings.serviceCharging,
      ServiceType.parking => Strings.serviceParking,
      ServiceType.overnight => Strings.serviceOvernight,
    };
    return Card(
      margin: const EdgeInsets.symmetric(horizontal: 16, vertical: 7),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(children: [
              Expanded(child: Text(b.listingTitle, style: theme.textTheme.titleMedium)),
              StatusChip(statusLabel(b.status), color: live ? theme.colorScheme.primary : null),
            ]),
            const SizedBox(height: 4),
            DetailRow(Icons.schedule, Text(when)),
            DetailRow(Icons.receipt_long_outlined, Text('$service · ${rupees(b.amountPaise)}')),
            if (b.vehicleReg != null) DetailRow(Icons.directions_car_outlined, Text(Strings.vehicleLine(b.vehicleReg!))),
            if (paid)
              Padding(
                padding: const EdgeInsets.only(top: 8),
                child: Row(children: [
                  Icon(Icons.check_circle, size: 18, color: theme.colorScheme.primary),
                  const SizedBox(width: 6),
                  const Text(Strings.received),
                ]),
              )
            else if (live && b.driverPaidAt != null)
              Padding(
                padding: const EdgeInsets.only(top: 8),
                child: Row(children: [
                  Icon(Icons.notifications_active_outlined, size: 18, color: theme.colorScheme.secondary),
                  const SizedBox(width: 6),
                  const Expanded(child: Text(Strings.driverSaysPaid)),
                ]),
              ),
            Wrap(
              spacing: 8,
              children: [
                if (live && !paid)
                  FilledButton(
                    key: Key('received-${b.id}'),
                    onPressed: _busy.contains(b.id) ? null : () => _markReceived(b),
                    child: const Text(Strings.markReceived),
                  ),
                if (b.status == 'CONFIRMED')
                  TextButton(
                    key: Key('host-cancel-${b.id}'),
                    onPressed: _busy.contains(b.id) ? null : () => _cancel(b),
                    child: const Text(Strings.cancelBooking),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

/// Edits the hourly prices, warning (and refusing to save) outside the allowed range.
class _EditPricesDialog extends StatefulWidget {
  const _EditPricesDialog({required this.listing});

  final Listing listing;

  @override
  State<_EditPricesDialog> createState() => _EditPricesDialogState();
}

class _EditPricesDialogState extends State<_EditPricesDialog> {
  late final _charging = TextEditingController(text: rupeesInput(widget.listing.chargingPaise));
  late final _parking = TextEditingController(text: rupeesInput(widget.listing.parkingPaise));
  late final _overnight = TextEditingController(text: widget.listing.overnightPaise > 0 ? rupeesInput(widget.listing.overnightPaise) : '');

  Listing get _l => widget.listing;

  /// Only a place offering both services can sell the overnight pass.
  bool get _offersPass => _l.services == ServiceType.both;

  @override
  void dispose() {
    _charging.dispose();
    _parking.dispose();
    _overnight.dispose();
    super.dispose();
  }

  int? _paise(String text) {
    final rupees = double.tryParse(text.trim());
    return rupees == null ? null : (rupees * 100).round();
  }

  String? get _chargingError {
    if (!_l.services.offersCharging) return null;
    final p = _paise(_charging.text);
    return p == null ? Strings.chargingLimit : chargingPriceError(p);
  }

  String? get _parkingError {
    if (!_l.services.offersParking) return null;
    final p = _paise(_parking.text);
    return p == null ? Strings.parkingLimit : parkingPriceError(p);
  }

  int? get _chargingChange {
    if (!_l.services.offersCharging) return null;
    final p = _paise(_charging.text);
    return p != null && p != _l.chargingPaise ? p : null;
  }

  int? get _parkingChange {
    if (!_l.services.offersParking) return null;
    final p = _paise(_parking.text);
    return p != null && p != _l.parkingPaise ? p : null;
  }

  /// Empty means "no overnight pass"; anything else must be within ₹150-₹300.
  String? get _overnightError {
    if (!_offersPass || _overnight.text.trim().isEmpty) return null;
    final p = _paise(_overnight.text);
    return p == null ? Strings.overnightLimit : overnightPriceError(p);
  }

  /// The new pass price in paise (0 switches it off), or null when it is unchanged.
  int? get _overnightChange {
    if (!_offersPass) return null;
    if (_overnight.text.trim().isEmpty) return _l.overnightPaise > 0 ? 0 : null;
    final p = _paise(_overnight.text);
    return p != null && p != _l.overnightPaise ? p : null;
  }

  bool get _canSave =>
      _chargingError == null &&
      _parkingError == null &&
      _overnightError == null &&
      (_chargingChange != null || _parkingChange != null || _overnightChange != null);

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text(Strings.editPrices),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (_l.services.offersCharging)
              TextField(
                key: const Key('edit-charging'),
                controller: _charging,
                keyboardType: const TextInputType.numberWithOptions(decimal: true),
                decoration: InputDecoration(labelText: Strings.chargingPriceLabel, errorText: _chargingError, errorMaxLines: 2),
                onChanged: (_) => setState(() {}),
              ),
            if (_l.services.offersParking)
              TextField(
                key: const Key('edit-parking'),
                controller: _parking,
                keyboardType: const TextInputType.numberWithOptions(decimal: true),
                decoration: InputDecoration(labelText: Strings.parkingPriceLabel, errorText: _parkingError, errorMaxLines: 2),
                onChanged: (_) => setState(() {}),
              ),
            if (_offersPass)
              TextField(
                key: const Key('edit-overnight'),
                controller: _overnight,
                keyboardType: const TextInputType.numberWithOptions(decimal: true),
                decoration: InputDecoration(labelText: Strings.overnightPriceLabel, errorText: _overnightError, errorMaxLines: 2),
                onChanged: (_) => setState(() {}),
              ),
          ],
        ),
      ),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context), child: const Text(Strings.cancelAction)),
        FilledButton(
          key: const Key('save-prices'),
          onPressed: _canSave
              ? () => Navigator.pop(context, (charging: _chargingChange, parking: _parkingChange, overnight: _overnightChange))
              : null,
          child: const Text(Strings.savePrices),
        ),
      ],
    );
  }
}
