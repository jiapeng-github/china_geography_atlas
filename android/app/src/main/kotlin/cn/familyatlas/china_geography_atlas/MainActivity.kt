package cn.familyatlas.china_geography_atlas

import android.content.Intent
import android.net.Uri
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterActivity() {
    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        flutterEngine.platformViewsController.registry.registerViewFactory(
            TerrainFlightView.type, TerrainFlightView.Factory(flutterEngine.dartExecutor.binaryMessenger)
        )
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "familyatlas/sources")
            .setMethodCallHandler { call, result ->
                if (call.method != "open") {
                    result.notImplemented()
                    return@setMethodCallHandler
                }
                val uri = Uri.parse(call.arguments as? String ?: "")
                val hosts = setOf("datav.aliyun.com", "www.mfa.gov.cn", "www.nanjing.gov.cn")
                val cm = getSystemService(CONNECTIVITY_SERVICE) as ConnectivityManager
                if (uri.scheme != "https" || uri.host !in hosts ||
                    cm.getNetworkCapabilities(cm.activeNetwork)?.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) != true) {
                    result.error("unavailable", "Source unavailable", null)
                } else {
                    try {
                        startActivity(Intent(Intent.ACTION_VIEW, uri))
                        result.success(null)
                    } catch (e: android.content.ActivityNotFoundException) {
                        result.error("browser", "No browser installed", null)
                    }
                }
            }
    }
}
