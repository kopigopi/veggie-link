package com.veggielink.game

import android.os.Bundle
import android.webkit.WebView
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge

class MainActivity : TauriActivity() {
  private var gameWebView: WebView? = null

  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    gameWebView = webView
    webView.overScrollMode = android.view.View.OVER_SCROLL_NEVER
    // Reserve system bars and display cutouts in every window orientation.
    val content = findViewById<android.view.View>(android.R.id.content)
    content.setBackgroundColor(android.graphics.Color.parseColor("#fff9eb"))
    androidx.core.view.ViewCompat.setOnApplyWindowInsetsListener(content) { view, insets ->
      val bars = insets.getInsets(androidx.core.view.WindowInsetsCompat.Type.systemBars() or
        androidx.core.view.WindowInsetsCompat.Type.displayCutout())
      view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
      insets
    }
    androidx.core.view.ViewCompat.requestApplyInsets(content)
    androidx.core.view.WindowInsetsControllerCompat(window, webView).apply {
      isAppearanceLightStatusBars = true
      isAppearanceLightNavigationBars = true
    }
    onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
      override fun handleOnBackPressed() {
        webView.evaluateJavascript("(function(){if(document.querySelector('.game-screen') || document.querySelector('dialog[open]')){window.dispatchEvent(new Event('app-back'));return true;}return false;})()") { handled ->
          if (handled == "false") finish()
        }
      }
    })
  }

  override fun onPause() {
    gameWebView?.evaluateJavascript("window.dispatchEvent(new Event('app-pause'))", null)
    super.onPause()
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
  }
}
