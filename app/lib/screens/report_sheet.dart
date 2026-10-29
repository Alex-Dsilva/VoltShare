import 'package:flutter/material.dart';

import '../api/api_client.dart';
import '../api/models.dart';
import '../strings.dart';
import '../util/errors.dart';

/// Opens the two-tap report sheet and thanks the driver afterwards. True when a report was sent.
Future<bool> showReportSheet(BuildContext context, {required ApiClient api, required Listing listing}) async {
  final sent = await showModalBottomSheet<bool>(
    context: context,
    isScrollControlled: true, // a small phone or large text must still fit the answers and an error line
    useSafeArea: true,
    builder: (_) => ReportSheet(api: api, listing: listing),
  );
  if (sent == true && context.mounted) {
    ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text(Strings.reportThanks)));
  }
  return sent == true;
}

/// Four answers to "what did you find?"; one tap sends the report and closes the sheet.
class ReportSheet extends StatefulWidget {
  const ReportSheet({super.key, required this.api, required this.listing});

  final ApiClient api;
  final Listing listing;

  @override
  State<ReportSheet> createState() => _ReportSheetState();
}

class _ReportSheetState extends State<ReportSheet> {
  bool _busy = false;
  String? _error;

  Future<void> _send(ReportType type) async {
    if (_busy) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await widget.api.report(widget.listing.id, type);
      if (mounted) Navigator.pop(context, true);
    } on Object catch (e) {
      if (mounted) setState(() => _error = errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    Widget answer(String label, IconData icon, ReportType type) => FilledButton.tonalIcon(
          style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)),
          onPressed: _busy ? null : () => _send(type),
          icon: Icon(icon),
          label: Text(label),
        );
    return SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(Strings.reportPrompt, style: theme.textTheme.titleMedium),
            const SizedBox(height: 12),
            answer(Strings.reportWorking, Icons.check_circle_outline, ReportType.working),
            const SizedBox(height: 8),
            answer(Strings.reportBusy, Icons.hourglass_bottom, ReportType.busy),
            const SizedBox(height: 8),
            answer(Strings.reportPowerCut, Icons.power_off_outlined, ReportType.noElectricity),
            const SizedBox(height: 8),
            answer(Strings.reportPhantom, Icons.wrong_location_outlined, ReportType.phantom),
            if (_error != null) ...[
              const SizedBox(height: 12),
              Text(_error!, textAlign: TextAlign.center, style: TextStyle(color: theme.colorScheme.error)),
            ],
          ],
        ),
      ),
    );
  }
}
