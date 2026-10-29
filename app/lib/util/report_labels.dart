import '../api/models.dart';
import '../strings.dart';

String reportLabel(ReportType type) => switch (type) {
      ReportType.working => Strings.reportWorking,
      ReportType.busy => Strings.reportBusy,
      ReportType.noElectricity => Strings.reportPowerCut,
      ReportType.brokenSocket => Strings.reportBrokenSocket,
      ReportType.phantom => Strings.reportPhantom,
    };
