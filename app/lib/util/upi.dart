/// The `upi://pay` link that opens the driver's UPI app with the host and amount filled in.
/// The amount is built from whole paise (no floating point), and there is deliberately no merchant code
/// (`mc`) or transaction reference (`tr`): this is a person-to-person payment, not a merchant one.
String upiUri({
  required String vpa,
  required String name,
  required int amountPaise,
  required String note,
}) {
  final amount = '${amountPaise ~/ 100}.${(amountPaise % 100).toString().padLeft(2, '0')}';
  return 'upi://pay?pa=$vpa&pn=${Uri.encodeComponent(name)}&am=$amount&cu=INR&tn=${Uri.encodeComponent(note)}';
}
