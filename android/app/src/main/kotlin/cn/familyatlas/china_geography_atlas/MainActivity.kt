package cn.familyatlas.china_geography_atlas

import android.content.Context
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel
import org.json.JSONArray

class MainActivity : FlutterActivity() {
    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        val messenger = flutterEngine.dartExecutor.binaryMessenger
        flutterEngine.platformViewsController.registry.registerViewFactory(
            TerrainFlightView.type, TerrainFlightView.Factory(messenger)
        )
        val preferences = getSharedPreferences("atlas-library", Context.MODE_PRIVATE)
        val fields = listOf("recent", "saved")
        MethodChannel(messenger, "familyatlas/library").setMethodCallHandler { call, result ->
            when (call.method) {
                "read" -> result.success(fields.associateWith { field ->
                    val values = runCatching { JSONArray(preferences.getString(field, "[]")) }
                        .getOrDefault(JSONArray())
                    List(values.length()) { values.optString(it) }
                })
                "write" -> {
                    val editor = preferences.edit()
                    fields.forEach { field ->
                        editor.putString(field, JSONArray(call.argument<List<String>>(field).orEmpty()).toString())
                    }
                    editor.apply()
                    result.success(null)
                }
                else -> result.notImplemented()
            }
        }
    }
}
