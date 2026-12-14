package com.veggielink.game

import android.app.Activity
import android.os.Build
import android.view.HapticFeedbackConstants
import android.webkit.WebView
import app.tauri.annotation.Command
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.Plugin

@TauriPlugin
class MatchHapticsPlugin(private val activity: Activity) : Plugin(activity) {
  private var gameWebView: WebView? = null

  override fun load(webView: WebView) {
    gameWebView = webView
  }

  @Command
  fun matchFeedback(invoke: Invoke) {
    activity.runOnUiThread {
      // The device tunes this short success feedback for its actuator. Default
      // flags respect system touch feedback; never fall back to a timed buzz.
      val feedback = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        HapticFeedbackConstants.CONFIRM
      } else {
        HapticFeedbackConstants.VIRTUAL_KEY
      }
      gameWebView?.performHapticFeedback(feedback)
      invoke.resolve()
    }
  }
}
