import 'dart:async';
import 'dart:io' show SocketException;

import 'package:http/http.dart' as http;

import '../api/api_client.dart';
import '../strings.dart';

/// Turns any error from the API layer into text a person can act on.
String errorText(Object error) {
  if (error is ApiException) {
    return switch (error.code) {
      'unauthorized' => Strings.errUnauthorized,
      'invalid_input' => error.message ?? Strings.errInvalidInput,
      'not_found' => Strings.errNotFound,
      'rate_limited' => Strings.errRateLimited,
      'slot_taken' => Strings.errSlotTaken,
      'too_many_active' => Strings.errTooManyActive,
      'listing_unavailable' => Strings.errListingUnavailable,
      'own_listing' => Strings.errOwnListing,
      'service_not_offered' => Strings.errServiceNotOffered,
      'cannot_check_in' => Strings.errCannotCheckIn,
      'cannot_cancel' => Strings.errCannotCancel,
      'not_payable' => Strings.errNotPayable,
      'already_reported' => Strings.errAlreadyReported,
      'too_many_listings' => Strings.errTooManyListings,
      'uploads_not_configured' => Strings.errUploadsNotConfigured,
      _ => Strings.errGeneric,
    };
  }
  if (error is TimeoutException || error is http.ClientException || error is SocketException) {
    return Strings.errOffline;
  }
  return Strings.errGeneric;
}
