import 'package:intl/intl.dart';

final _inr = NumberFormat.currency(locale: 'en_IN', symbol: '₹', decimalDigits: 2);

/// Formats integer paise for display, e.g. 4000 -> ₹40.00.
String rupees(int paise) => _inr.format(paise / 100);

/// A price as a person would type it in a rupees field: 4000 -> "40", 3333 -> "33.33".
String rupeesInput(int paise) => paise % 100 == 0 ? '${paise ~/ 100}' : (paise / 100).toStringAsFixed(2);
