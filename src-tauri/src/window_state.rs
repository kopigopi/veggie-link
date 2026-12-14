use serde::{Deserialize, Serialize};
use std::{fs, path::PathBuf, sync::Mutex};
use tauri::{LogicalSize, Manager, WindowEvent};

#[derive(Deserialize, Serialize)]
struct WindowState {
    width: f64,
    height: f64,
    maximized: bool,
}

struct TrackedState {
    path: PathBuf,
    window: Mutex<WindowState>,
}

pub fn setup(app: &mut tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    let window = app
        .get_webview_window("main")
        .ok_or("Main window missing")?;
    let state_path = app.path().app_config_dir()?.join("window-state.json");
    let saved = fs::read(&state_path)
        .ok()
        .and_then(|bytes| serde_json::from_slice::<WindowState>(&bytes).ok())
        .filter(|state| {
            state.width.is_finite()
                && state.height.is_finite()
                && state.width >= 320.0
                && state.height >= 320.0
        });
    if let Some(state) = &saved {
        window.set_size(LogicalSize::new(state.width, state.height))?;
    }
    window.center()?;
    let size = window
        .inner_size()?
        .to_logical::<f64>(window.scale_factor()?);
    let maximized = saved.is_some_and(|state| state.maximized);
    app.manage(TrackedState {
        path: state_path,
        window: Mutex::new(WindowState {
            width: size.width,
            height: size.height,
            maximized,
        }),
    });
    if maximized {
        window.maximize()?;
    }
    // Show the restored dimensions directly, without flashing the default window.
    window.show()?;
    Ok(())
}

pub fn on_window_event(window: &tauri::Window, event: &WindowEvent) {
    if window.label() != "main"
        || !matches!(
            event,
            WindowEvent::Resized(_) | WindowEvent::CloseRequested { .. }
        )
    {
        return;
    }
    let Some(tracked) = window.try_state::<TrackedState>() else {
        return;
    };
    let mut state = tracked.window.lock().unwrap();
    match event {
        WindowEvent::Resized(size) => {
            if window.is_minimized().unwrap_or(true) {
                return;
            }
            state.maximized = window.is_maximized().unwrap_or(state.maximized);
            // Preserve the normal dimensions while Windows maximizes or minimizes.
            if !state.maximized {
                if let Ok(scale) = window.scale_factor() {
                    let size = size.to_logical::<f64>(scale);
                    state.width = size.width;
                    state.height = size.height;
                }
            }
        }
        WindowEvent::CloseRequested { .. } => {
            let result = (|| -> Result<(), Box<dyn std::error::Error>> {
                fs::create_dir_all(tracked.path.parent().ok_or("Config directory missing")?)?;
                fs::write(&tracked.path, serde_json::to_vec(&*state)?)?;
                Ok(())
            })();
            if let Err(error) = result {
                eprintln!("Failed to save window state: {error}");
            }
        }
        _ => {}
    }
}
