use tauri::{plugin::{Builder, PluginHandle, TauriPlugin}, Manager, Wry};

struct MatchHaptics(PluginHandle<Wry>);

pub fn init() -> TauriPlugin<Wry> {
    Builder::new("match-haptics")
        .setup(|app, api| {
            let handle = api.register_android_plugin("com.veggielink.game", "MatchHapticsPlugin")?;
            app.manage(MatchHaptics(handle));
            Ok(())
        })
        .build()
}

#[tauri::command]
pub async fn match_haptic(app: tauri::AppHandle) -> Result<(), String> {
    app.state::<MatchHaptics>().0
        .run_mobile_plugin::<()>("matchFeedback", ())
        .map_err(|error| error.to_string())
}
