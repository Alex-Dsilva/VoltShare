import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../api/api_client.dart';
import '../api/models.dart';
import '../strings.dart';
import '../util/errors.dart';
import '../util/money.dart';
import '../util/upi.dart';
import '../widgets/contact_host.dart';
import '../widgets/status_chip.dart';
import 'pay_sheet.dart';

String statusLabel(String status) => switch (status) {
      'CONFIRMED' => Strings.statusConfirmed,
      'CHECKED_IN' => Strings.statusCheckedIn,
      'COMPLETED' => Strings.statusCompleted,
      'NO_SHOW' => Strings.statusNoShow,
      'CANCELLED' => Strings.statusCancelled,
      _ => status,
    };

String _serviceLabel(ServiceType s) => switch (s) {
      ServiceType.both => Strings.serviceBoth,
      ServiceType.charging => Strings.serviceCharging,
      ServiceType.parking => Strings.serviceParking,
      ServiceType.overnight => Strings.serviceOvernight,
    };

/// The driver's bookings, with the buttons to pay the host, check in and cancel.
class BookingsScreen extends StatefulWidget {
  const BookingsScreen({
    super.key,
    required this.api,
    required this.launch,
    required this.copy,
    this.now = DateTime.now,
    this.refresh,
    this.onNavigate,
    this.onCharge,
  });

  final ApiClient api;

  /// Opens a link in another app; false when nothing could handle it.
  final Future<bool> Function(Uri) launch;
  final Future<void> Function(String) copy;
  final DateTime Function() now;

  /// Reload whenever this notifies (the shell pings it when the tab opens or a booking is made).
  final Listenable? refresh;

  /// Turn-by-turn to the place; the button is hidden without it.
  final void Function(Booking)? onNavigate;

  /// The charging timer; the button is hidden without it.
  final void Function(Booking)? onCharge;

  @override
  State<BookingsScreen> createState() => _BookingsScreenState();
}

class _BookingsScreenState extends State<BookingsScreen> {
  List<Booking> _bookings = const [];
  String? _error;
  bool _loading = true;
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
      final bookings = await widget.api.myBookings();
      if (mounted) setState(() => _bookings = bookings);
    } on Object catch (e) {
      if (mounted) setState(() => _error = errorText(e));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _snack(String text) {
    if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));
  }

  /// Runs [action] for one booking at a time, so a double tap cannot send it twice.
  Future<void> _once(Booking b, Future<void> Function() action) async {
    if (!_busy.add(b.id)) return;
    setState(() {});
    try {
      await action();
    } on Object catch (e) {
      _snack(errorText(e));
    } finally {
      _busy.remove(b.id);
      if (mounted) setState(() {});
    }
  }

  Future<void> _pay(Booking b) => _once(b, () async {
        final p = b.payment!;
        final vpa = p.payeeVpa;
        if (vpa == null) return; // the Pay button is not shown without one
        final link = upiUri(
          vpa: vpa,
          name: p.payeeName.isEmpty ? b.listingTitle : p.payeeName,
          amountPaise: p.amountPaise,
          note: p.note,
        );
        if (!await widget.launch(Uri.parse(link))) {
          await widget.copy(vpa);
          _snack(Strings.upiNotOpened(vpa));
        }
      });

  Future<void> _copy(Booking b) async {
    final vpa = b.payment?.payeeVpa;
    if (vpa == null) return;
    await widget.copy(vpa);
    _snack(Strings.upiCopied(vpa));
  }

  Future<void> _checkIn(Booking b) => _once(b, () async {
        await widget.api.checkIn(b.id);
        await _load();
      });

  Future<void> _cancel(Booking b) async {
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
    await _once(b, () async {
      try {
        await widget.api.cancel(b.id);
      } finally {
        await _load(); // either way, show the server's current state
      }
    });
  }

  Future<void> _openPayment(Booking b) async {
    final updated = await showPaySheet(context, api: widget.api, booking: b, launch: widget.launch, copy: widget.copy);
    if (updated != null) await _load();
  }

  bool _upcoming(Booking b) => (b.status == 'CONFIRMED' || b.status == 'CHECKED_IN') && b.endAt.isAfter(widget.now());

  /// Check-in opens 30 minutes before the start and closes 15 minutes after (the server decides; this is the hint).
  bool _inCheckInWindow(Booking b) {
    final now = widget.now();
    return !now.isBefore(b.startAt.subtract(const Duration(minutes: 30))) && !now.isAfter(b.startAt.add(const Duration(minutes: 15)));
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return SafeArea(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 12, 16, 4),
            child: Text(Strings.bookingsTitle, style: theme.textTheme.headlineSmall),
          ),
          Expanded(child: _body(theme)),
        ],
      ),
    );
  }

  Widget _body(ThemeData theme) {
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
    final upcoming = _bookings.where(_upcoming).toList();
    final past = _bookings.where((b) => !_upcoming(b)).toList();
    return RefreshIndicator(
      onRefresh: _load,
      child: _bookings.isEmpty
          ? ListView(children: [
              const SizedBox(height: 64),
              Icon(Icons.event_available_outlined, size: 64, color: theme.colorScheme.outline),
              const Padding(padding: EdgeInsets.all(24), child: Text(Strings.noBookings, textAlign: TextAlign.center)),
            ])
          : ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.only(bottom: 16),
              children: [
                if (upcoming.isNotEmpty) _header(theme, Strings.upcoming),
                for (final b in upcoming) _card(theme, b),
                if (past.isNotEmpty) _header(theme, Strings.past),
                for (final b in past) _card(theme, b),
              ],
            ),
    );
  }

  Widget _header(ThemeData theme, String text) => SectionLabel(text);

  Widget _card(ThemeData theme, Booking b) {
    final scheme = theme.colorScheme;
    final busy = _busy.contains(b.id);
    final live = b.payment != null;
    final canPay = b.payment?.payeeVpa != null;
    final paid = b.paidConfirmedAt != null;
    final upcoming = _upcoming(b);
    final when = '${DateFormat('EEE d MMM, h:mm a').format(b.startAt.toLocal())} – ${DateFormat('h:mm a').format(b.endAt.toLocal())}';
    final statusColor = switch (b.status) {
      'CONFIRMED' || 'CHECKED_IN' => scheme.primary,
      'COMPLETED' => scheme.onSurface,
      _ => null,
    };
    return Card(
      margin: const EdgeInsets.symmetric(horizontal: 16, vertical: 7),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  width: 52,
                  padding: const EdgeInsets.symmetric(vertical: 8),
                  decoration: BoxDecoration(color: scheme.primaryContainer, borderRadius: BorderRadius.circular(14)),
                  child: Column(children: [
                    Text(DateFormat('MMM').format(b.startAt.toLocal()).toUpperCase(),
                        style: theme.textTheme.labelSmall?.copyWith(color: scheme.primary, fontWeight: FontWeight.w800)),
                    Text(DateFormat('d').format(b.startAt.toLocal()),
                        style: theme.textTheme.titleLarge?.copyWith(color: scheme.onSurface, fontWeight: FontWeight.w900)),
                  ]),
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(b.listingTitle, style: theme.textTheme.titleMedium),
                    Text(when, style: theme.textTheme.bodyMedium),
                    Text('${_serviceLabel(b.service)} · ${Strings.hoursText(b.durationHours)} · ${rupees(b.amountPaise)}',
                        style: theme.textTheme.bodyMedium?.copyWith(color: scheme.onSurfaceVariant)),
                  ]),
                ),
                const SizedBox(width: 8),
                StatusChip(statusLabel(b.status), color: statusColor),
              ],
            ),
            if (b.listingAddress.isNotEmpty || (live && b.hostPhone != null)) ...[
              const SizedBox(height: 12),
              Divider(height: 1, color: scheme.outlineVariant),
              const SizedBox(height: 4),
            ],
            if (b.listingAddress.isNotEmpty) DetailRow(Icons.place_outlined, Text(b.listingAddress)),
            if (live && b.hostPhone != null) DetailRow(Icons.call_outlined, Text(Strings.hostPhoneLabel(b.hostPhone!))),
            if (live && !canPay && !paid)
              Padding(padding: const EdgeInsets.only(top: 8), child: Text(Strings.hostNoUpi, style: theme.textTheme.bodySmall)),
            // Payment state, tappable for the full payment step.
            if (live && (canPay || paid))
              Padding(
                padding: const EdgeInsets.only(top: 12),
                child: InkWell(
                  key: const Key('open-payment'),
                  borderRadius: BorderRadius.circular(14),
                  onTap: () => _openPayment(b),
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                    decoration: BoxDecoration(
                      color: paid ? scheme.primaryContainer : scheme.surfaceContainer,
                      borderRadius: BorderRadius.circular(14),
                    ),
                    child: Row(children: [
                      Icon(
                        paid ? Icons.check_circle : (b.driverPaidAt != null ? Icons.hourglass_top : Icons.account_balance_wallet_outlined),
                        size: 20,
                        color: paid ? scheme.primary : scheme.onSurfaceVariant,
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(paid
                            ? Strings.hostConfirmedPayment
                            : (b.driverPaidAt != null ? Strings.waitingForHost : Strings.unpaid)),
                      ),
                      const Icon(Icons.chevron_right),
                    ]),
                  ),
                ),
              ),
            if (live || b.status == 'CONFIRMED')
              Padding(
                padding: const EdgeInsets.only(top: 12),
                child: Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    if (canPay && !paid && b.driverPaidAt == null)
                      FilledButton.icon(
                        key: const Key('pay-host'),
                        icon: const Icon(Icons.payments_outlined),
                        label: const Text(Strings.payHost),
                        onPressed: busy ? null : () => _pay(b),
                      ),
                    if (canPay && !paid)
                      OutlinedButton(key: const Key('copy-upi'), onPressed: () => _copy(b), child: const Text(Strings.copyUpiId)),
                    if (b.status == 'CONFIRMED')
                      FilledButton.tonal(
                        key: const Key('check-in'),
                        onPressed: !busy && _inCheckInWindow(b) ? () => _checkIn(b) : null,
                        child: const Text(Strings.imHere),
                      ),
                    if (b.status == 'CHECKED_IN' && upcoming && widget.onCharge != null && b.service.offersCharging)
                      FilledButton.icon(
                        key: const Key('open-charging'),
                        onPressed: () => widget.onCharge!(b),
                        icon: const Icon(Icons.timer_outlined),
                        label: const Text(Strings.openCharging),
                      ),
                    if (upcoming && widget.onNavigate != null)
                      OutlinedButton.icon(
                        key: const Key('navigate-booking'),
                        onPressed: () => widget.onNavigate!(b),
                        icon: const Icon(Icons.navigation_outlined),
                        label: const Text(Strings.navigate),
                      ),
                    if (b.status == 'CONFIRMED' && !paid)
                      TextButton(
                        key: const Key('cancel-booking'),
                        onPressed: busy ? null : () => _cancel(b),
                        child: const Text(Strings.cancelBooking),
                      ),
                  ],
                ),
              ),
            if (live && upcoming && b.hostPhone != null) ...[
              const SizedBox(height: 10),
              ContactHost(phone: b.hostPhone!, launch: widget.launch, message: Strings.whatsAppAboutBooking(b.listingTitle)),
            ],
          ],
        ),
      ),
    );
  }
}
