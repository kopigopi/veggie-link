#[cfg(target_os = "android")]
mod haptics;

#[cfg(windows)]
mod window_state;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    #[cfg(windows)]
    let builder = builder
        .setup(window_state::setup)
        .on_window_event(window_state::on_window_event);
    #[cfg(target_os = "android")]
    let builder = builder
        .plugin(haptics::init())
        .invoke_handler(tauri::generate_handler![haptics::match_haptic]);
    builder
        .run(tauri::generate_context!())
        .expect("Failed to start Veggie Link");
}
