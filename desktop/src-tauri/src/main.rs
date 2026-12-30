#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[cfg(any(windows, test))]
mod project;

#[cfg(windows)]
mod files {
    use super::project::{self, Project};
    use rfd::AsyncFileDialog;
    use tauri::{Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

    // Keep the optional model UI inside a dedicated PC window. The public
    // server never distributes this script or a playable page.
    #[tauri::command]
    pub async fn open_service(window: WebviewWindow, demo: bool) -> Result<(), &'static str> {
        let (label, origin) = if demo {
            ("demo", "http://127.0.0.1:4174/")
        } else {
            ("service", "http://127.0.0.1:4173/")
        };
        if let Some(existing) = window.get_webview_window(label) {
            return existing.set_focus().map_err(|_| "无法切换到服务窗口。");
        }
        WebviewWindowBuilder::new(
            window.app_handle(),
            label,
            WebviewUrl::External(origin.parse().expect("fixed local origin")),
        )
        .title("思无界 · 服务创作台")
        .inner_size(1280.0, 860.0)
        .initialization_script(include_str!("../dist/service-init.js"))
        .build()
        .map(|_| ())
        .map_err(|_| "无法打开本机服务，请确认服务已启动。")
    }

    fn dialog(window: &WebviewWindow) -> AsyncFileDialog {
        AsyncFileDialog::new()
            .set_parent(window)
            .add_filter("ThinkBeyond 工程", &[project::EXT])
    }

    // Only the native picker supplies a path. The editor receives validated data.
    #[tauri::command]
    pub async fn open_project(window: WebviewWindow) -> Result<Option<Project>, &'static str> {
        let Some(file) = dialog(&window)
            .set_title("打开工程为独立草稿")
            .pick_file()
            .await
        else {
            return Ok(None);
        };
        project::read(file.path()).map(Some)
    }

    #[tauri::command]
    pub async fn save_project(window: WebviewWindow, data: String) -> Result<bool, &'static str> {
        let project = Project::decode(data.as_bytes())?;
        let Some(file) = dialog(&window)
            .set_title("保存 ThinkBeyond 工程")
            .set_file_name(project.file_name())
            .save_file()
            .await
        else {
            return Ok(false);
        };
        project.write(file.path())?;
        Ok(true)
    }
}

fn main() {
    let app = tauri::Builder::default();
    #[cfg(windows)]
    let app = app.invoke_handler(tauri::generate_handler![
        files::open_service,
        files::open_project,
        files::save_project
    ]);
    app.run(tauri::generate_context!())
        .expect("error while running ThinkBeyond desktop application")
}
