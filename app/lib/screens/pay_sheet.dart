import 'package:flutter/material.dart';

import '../api/api_client.dart';
import '../api/models.dart';
import '../strings.dart';
import '../util/errors.dart';
import '../util/money.dart';
import '../util/upi.dart';
import '../widgets/contact_host.dart';

/// Opens the payment step for [booking]. Resolves to the updated booking when the driver tapped "I've paid".
Future<Booking?> showPaySheet(
  BuildContext context, {
  required ApiClient api,
  required Booking booking,
  required Future<bool> Function(Uri) launch,
  required Future<void> Function(String) copy,
}) =>
    showModalBottomSheet<Booking>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (_) => PaySheet(api: api, booking: booking, launch: launch, copy: copy),
    );

/// Pay the host directly by UPI: amount, one tap into the UPI app, then "I've paid" for the host to confirm.
class PaySheet extends StatefulWidget {
  const PaySheet({super.key, required this.api, required this.booking, required this.launch, required this.copy});

  final ApiClient api;
  final Booking booking;
  final Future<bool> Function(Uri) launch;
  final Future<void> Function(String) copy;

  @override
  State<PaySheet> createState() => _PaySheetState();
}

class _PaySheetState extends State<PaySheet> {
  late final Booking _b = widget.booking;
  bool _busy = false;
  bool _opened = false;

  void _snack(String text) {
    if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));
  }

  Future<void> _pay() async {
    final p = _b.payment!;
    final vpa = p.payeeVpa!;
    final link = upiUri(vpa: vpa, name: p.payeeName.isEmpty ? _b.listingTitle : p.payeeName, amountPaise: p.amountPaise, note: p.note);
    if (await widget.launch(Uri.parse(link))) {
      setState(() => _opened = true);
    } else {
      await widget.copy(vpa);
      _snack(Strings.upiNotOpened(vpa));
    }
  }

  Future<void> _paid() async {
    setState(() => _busy = true);
    try {
      final updated = await widget.api.driverPaid(_b.id);
      if (mounted) Navigator.pop(context, updated);
    } on Object catch (e) {
      _snack(errorText(e));
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final scheme = theme.colorScheme;
    final p = _b.payment;
    final vpa = p?.payeeVpa;
    final confirmed = _b.paidConfirmedAt != null;
    final claimed = _b.driverPaidAt != null;
    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(24, 0, 24, 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(Strings.payTitle, style: theme.textTheme.titleMedium?.copyWith(color: scheme.onSurfaceVariant)),
          const SizedBox(height: 4),
          Text(rupees(_b.amountPaise), style: theme.textTheme.displaySmall?.copyWith(fontWeight: FontWeight.w800)),
          Text(_b.listingTitle, style: theme.textTheme.bodyLarge),
          const SizedBox(height: 20),
          if (vpa != null) ...[
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(color: scheme.surfaceContainer, borderRadius: BorderRadius.circular(20)),
              child: Row(children: [
                CircleAvatar(backgroundColor: scheme.primaryContainer, child: Icon(Icons.account_balance_wallet_outlined, color: scheme.onPrimaryContainer)),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(p!.payeeName.isEmpty ? _b.listingTitle : p.payeeName, style: theme.textTheme.titleSmall),
                    Text(vpa, style: theme.textTheme.bodyMedium?.copyWith(color: scheme.onSurfaceVariant)),
                  ]),
                ),
                IconButton(
                  tooltip: Strings.copyUpiId,
                  icon: const Icon(Icons.copy),
                  onPressed: () async {
                    await widget.copy(vpa);
                    _snack(Strings.upiCopied(vpa));
                  },
                ),
              ]),
            ),
            const SizedBox(height: 20),
            for (final (i, text, done) in [
              (1, Strings.payStep1, _opened || claimed || confirmed),
              (2, Strings.payStep2, claimed || confirmed),
              (3, Strings.payStep3, confirmed),
            ])
              Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: Row(children: [
                  CircleAvatar(
                    radius: 14,
                    backgroundColor: done ? scheme.primary : scheme.surfaceContainerHigh,
                    child: done
                        ? Icon(Icons.check, size: 16, color: scheme.onPrimary)
                        : Text('$i', style: theme.textTheme.labelLarge),
                  ),
                  const SizedBox(width: 12),
                  Expanded(child: Text(text)),
                ]),
              ),
            const SizedBox(height: 12),
            if (confirmed)
              const _Banner(icon: Icons.verified, text: Strings.hostConfirmedPayment)
            else if (claimed)
              const _Banner(icon: Icons.hourglass_top, text: Strings.waitingForHost)
            else ...[
              FilledButton.icon(
                key: const Key('sheet-pay'),
                onPressed: _pay,
                icon: const Icon(Icons.payments_outlined),
                label: Text(Strings.payWithUpi(rupees(_b.amountPaise))),
              ),
              const SizedBox(height: 10),
              OutlinedButton.icon(
                key: const Key('driver-paid'),
                onPressed: _busy ? null : _paid,
                icon: const Icon(Icons.done_all),
                label: const Text(Strings.iHavePaid),
              ),
            ],
          ] else
            const _Banner(icon: Icons.info_outline, text: Strings.hostNoUpi),
          if (_b.hostPhone != null) ...[
            const SizedBox(height: 24),
            Text(Strings.questionsContactHost, style: theme.textTheme.titleSmall),
            const SizedBox(height: 8),
            ContactHost(phone: _b.hostPhone!, launch: widget.launch, message: Strings.whatsAppAboutBooking(_b.listingTitle)),
          ],
        ],
      ),
    );
  }
}

class _Banner extends StatelessWidget {
  const _Banner({required this.icon, required this.text});

  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(color: scheme.primaryContainer, borderRadius: BorderRadius.circular(16)),
      child: Row(children: [
        Icon(icon, color: scheme.onPrimaryContainer),
        const SizedBox(width: 10),
        Expanded(child: Text(text, style: TextStyle(color: scheme.onPrimaryContainer))),
      ]),
    );
  }
}
