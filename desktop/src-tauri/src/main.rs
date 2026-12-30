#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[cfg(any(windows, test))]
mod project;
#[cfg(windows)]
mod updates;

#[cfg(windows)]
mod files {
    use super::project::{self, Project};
    use rfd::AsyncFileDialog;
    use tauri::WebviewWindow;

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
    let app = app
        .setup(|app| {
            updates::start(app.handle());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            updates::update_status,
            updates::open_release_page,
            files::open_project,
            files::save_project
        ]);
    app.run(tauri::generate_context!())
        .expect("error while running ThinkBeyond desktop application")
}
