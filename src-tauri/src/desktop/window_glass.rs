use tauri::WebviewWindow;

#[cfg(any(windows, target_os = "macos"))]
use tauri::window::{Effect, EffectsBuilder};

#[cfg(windows)]
fn apply_windows_corners(window: &WebviewWindow) {
    use std::ffi::c_void;
    use windows_sys::Win32::System::LibraryLoader::{GetProcAddress, LoadLibraryA};

    type DwmSetWindowAttributeFn = unsafe extern "system" fn(isize, u32, *const c_void, u32) -> i32;

    const DWMWA_WINDOW_CORNER_PREFERENCE: u32 = 33;
    const DWMWCP_ROUND: u32 = 2;

    if let Ok(hwnd) = window.hwnd() {
        unsafe {
            let module = LoadLibraryA(c"dwmapi.dll".as_ptr().cast());
            if !module.is_null() {
                if let Some(proc) = GetProcAddress(module, c"DwmSetWindowAttribute".as_ptr().cast())
                {
                    let func: DwmSetWindowAttributeFn = std::mem::transmute(proc);
                    let pref = DWMWCP_ROUND;
                    let _ = func(
                        hwnd.0 as isize,
                        DWMWA_WINDOW_CORNER_PREFERENCE,
                        (&pref as *const u32).cast(),
                        std::mem::size_of::<u32>() as u32,
                    );
                }
            }
        }
    }
}

pub fn apply(window: &WebviewWindow, clear: bool) {
    let _ = window.set_shadow(true);

    #[cfg(windows)]
    {
        use tauri::window::Color;
        apply_windows_corners(window);
        let tint = if clear {
            Color(240, 245, 255, 10)
        } else {
            Color(18, 20, 25, 168)
        };
        let effects = EffectsBuilder::new()
            .effect(Effect::Acrylic)
            .color(tint)
            .build();
        let _ = window.set_effects(effects);
    }

    #[cfg(target_os = "macos")]
    {
        use tauri::window::EffectState;
        let effect = if clear {
            Effect::UnderWindowBackground
        } else {
            Effect::HudWindow
        };
        let effects = EffectsBuilder::new()
            .effect(effect)
            .state(EffectState::Active)
            .radius(16.0)
            .build();
        let _ = window.set_effects(effects);
    }

    #[cfg(not(any(windows, target_os = "macos")))]
    {
        let _ = clear;
    }
}
