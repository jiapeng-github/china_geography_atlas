package cn.familyatlas.china_geography_atlas

import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.view.View
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import io.flutter.plugin.common.BinaryMessenger
import io.flutter.plugin.common.MethodChannel
import io.flutter.plugin.common.StandardMessageCodec
import io.flutter.plugin.platform.PlatformView
import io.flutter.plugin.platform.PlatformViewFactory

@SuppressLint("SetJavaScriptEnabled")
class TerrainFlightView(context: Context, id: Int, messenger: BinaryMessenger, params: Map<*, *>?) : PlatformView {
    companion object {
        const val type = "familyatlas/terrain-flight"
        private const val mapUrl = "file:///android_asset/index.html"
        private val sourceHosts = setOf(
            "registry.opendata.aws", "www.naturalearthdata.com", "github.com", "datav.aliyun.com", "www.mfa.gov.cn",
            "whc.unesco.org", "wwj.beijing.gov.cn", "slj.yq.gov.cn"
        )
    }

    class Factory(private val messenger: BinaryMessenger) :
        PlatformViewFactory(StandardMessageCodec.INSTANCE) {
        override fun create(context: Context, viewId: Int, args: Any?): PlatformView =
            TerrainFlightView(context, viewId, messenger, args as? Map<*, *>)
    }

    private val browser = WebView(context)
    private val channel = MethodChannel(messenger, "$type/$id")

    init {
        val embedded = params?.get("embedded") == true
        val entryUrl = Uri.parse(mapUrl).buildUpon().apply {
            if (embedded) appendQueryParameter("embedded", "1")
            (params?.get("place") as? String)?.let { appendQueryParameter("place", it) }
        }.build().toString()
        browser.setBackgroundColor(Color.rgb(205, 229, 226))
        browser.isHorizontalScrollBarEnabled = false
        browser.isVerticalScrollBarEnabled = false
        browser.settings.apply {
            javaScriptEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            blockNetworkLoads = true
            useWideViewPort = true
            textZoom = 100
            setSupportZoom(false)
        }
        browser.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val uri = request.url
                if (uri.toString() == entryUrl) return false
                if (embedded && request.isForMainFrame && request.hasGesture() && uri.toString() == "familyatlas://home") {
                    channel.invokeMethod("home", null)
                    return true
                }
                if (request.isForMainFrame && request.hasGesture() &&
                    uri.scheme == "https" && uri.host in sourceHosts) {
                    try {
                        context.startActivity(Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                    } catch (_: ActivityNotFoundException) {
                        // Offline attribution is also printed inside the viewer.
                    }
                }
                return true
            }
        }
        channel.setMethodCallHandler { call, result ->
            if (call.method == "back") {
                browser.evaluateJavascript("Boolean(window.terrainFlightBack && window.terrainFlightBack())") {
                    result.success(it == "true")
                }
            } else {
                result.notImplemented()
            }
        }
        browser.loadUrl(entryUrl)
    }

    override fun getView(): View = browser

    override fun dispose() {
        channel.setMethodCallHandler(null)
        browser.stopLoading()
        browser.destroy()
    }
}
