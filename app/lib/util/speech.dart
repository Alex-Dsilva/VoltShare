final _money = RegExp(r'₹\s?(\d[\d,]*)(?:\.(\d{1,2}))?');

/// Screen text made easier to hear: "₹35.50/hr" becomes "35 rupees 50 paise per hour".
String spoken(String text) {
  return text.replaceAllMapped(_money, (m) {
    final rupees = int.parse(m[1]!.replaceAll(',', ''));
    final paise = int.parse((m[2] ?? '').padRight(2, '0'));
    final parts = [
      if (rupees > 0) '$rupees ${rupees == 1 ? 'rupee' : 'rupees'}',
      if (paise > 0) '$paise paise',
    ];
    return parts.isEmpty ? '0 rupees' : parts.join(' ');
  }).replaceAll('/hr', ' per hour').replaceAll(' · ', '. ');
}
