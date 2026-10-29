import 'package:intl/intl.dart';

final _inr = NumberFormat.currency(locale: 'en_IN', symbol: '₹', decimalDigits: 2);

/// Formats integer paise for display, e.g. 4000 -> ₹40.00.
String rupees(int paise) => _inr.format(paise / 100);
