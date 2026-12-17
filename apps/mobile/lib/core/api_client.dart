import 'package:cookie_jar/cookie_jar.dart';
import 'package:dio/dio.dart';
import 'package:dio_cookie_manager/dio_cookie_manager.dart';

class ApiClient {
  ApiClient._() {
    final options = BaseOptions(
      baseUrl: const String.fromEnvironment(
        'API_BASE_URL',
        defaultValue: 'http://10.0.2.2:3000/v1',
      ),
      connectTimeout: const Duration(seconds: 10),
      receiveTimeout: const Duration(seconds: 15),
      headers: const {'Accept': 'application/json'},
    );

    dio = Dio(options);
    refreshDio = Dio(options);
    dio.interceptors.add(CookieManager(cookieJar));
    refreshDio.interceptors.add(CookieManager(cookieJar));

    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) {
          final token = accessToken;
          if (token != null) {
            options.headers['Authorization'] = 'Bearer $token';
          }
          handler.next(options);
        },
        onError: (error, handler) async {
          final path = error.requestOptions.path;
          final canRefresh = error.response?.statusCode == 401 &&
              error.requestOptions.extra['authRetry'] != true &&
              !path.endsWith('/auth/login') &&
              !path.endsWith('/auth/refresh') &&
              !path.endsWith('/auth/register');

          if (!canRefresh) {
            handler.next(error);
            return;
          }

          final token = await _refreshAccessToken();
          if (token == null) {
            handler.next(error);
            return;
          }

          final request = error.requestOptions;
          request.extra['authRetry'] = true;
          request.headers['Authorization'] = 'Bearer $token';
          try {
            final response = await dio.fetch<dynamic>(request);
            handler.resolve(response);
          } on DioException catch (retryError) {
            handler.next(retryError);
          }
        },
      ),
    );
  }

  static final ApiClient instance = ApiClient._();

  final CookieJar cookieJar = CookieJar();
  late final Dio dio;
  late final Dio refreshDio;
  String? accessToken;
  Future<String?>? _refreshing;

  void setAccessToken(String token) {
    accessToken = token;
  }

  Future<String?> _refreshAccessToken() async {
    final pending = _refreshing ??= _performRefresh();
    try {
      return await pending;
    } finally {
      if (identical(_refreshing, pending)) _refreshing = null;
    }
  }

  Future<String?> _performRefresh() async {
    try {
      final response = await refreshDio.post('/auth/refresh');
      final token = response.data is Map
          ? (response.data as Map)['accessToken']?.toString()
          : null;
      if (token == null || token.isEmpty) {
        accessToken = null;
        return null;
      }
      accessToken = token;
      return token;
    } on DioException {
      accessToken = null;
      await cookieJar.deleteAll();
      return null;
    }
  }

  Future<String?> refreshSession() => _refreshAccessToken();

  Future<void> logout() async {
    try {
      await dio.post('/auth/logout');
    } on DioException {
      // Clear local credentials even when the network is unavailable.
    } finally {
      await clearSession();
    }
  }

  Future<void> clearSession() async {
    accessToken = null;
    await cookieJar.deleteAll();
  }
}
