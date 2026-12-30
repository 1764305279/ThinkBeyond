#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[cfg(windows)]
mod player;
#[cfg(any(windows, test))]
mod project;
#[cfg(any(windows, test))]
mod publication;
#[cfg(windows)]
mod window;

#[cfg(windows)]
#[tauri::command]
async fn play_game(cfg: project::Revision, title: String) -> Result<bool, String> {
    if !project::label(&title, 24) {
        return Err("请检查游戏名称。".into());
    }
    tauri::async_runtime::spawn_blocking(move || window::play(cfg, &title))
        .await
        .map_err(|_| "游戏窗口已意外关闭。".to_string())?
}

#[cfg(windows)]
mod files {
    use super::project::{self, Project};
    use super::publication::{self, Publication};
    use rfd::AsyncFileDialog;
    use tauri::WebviewWindow;

    #[tauri::command]
    pub async fn open_game(window: WebviewWindow) -> Result<Option<Publication>, &'static str> {
        let Some(file) = AsyncFileDialog::new()
            .set_parent(&window)
            .add_filter("思无界游戏包", &[publication::EXT])
            .set_title("添加游戏到发现页")
            .pick_file()
            .await
        else {
            return Ok(None);
        };
        Publication::read(file.path()).map(Some)
    }

    #[tauri::command]
    pub async fn save_game(window: WebviewWindow, data: String) -> Result<bool, &'static str> {
        let game = Publication::decode(data.as_bytes())?;
        let Some(file) = AsyncFileDialog::new()
            .set_parent(&window)
            .add_filter("思无界游戏包", &[publication::EXT])
            .set_title("分享游戏包")
            .set_file_name(game.file_name())
            .save_file()
            .await
        else {
            return Ok(false);
        };
        game.write(file.path())?;
        Ok(true)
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
        play_game,
        files::open_game,
        files::save_game,
        files::open_project,
        files::save_project
    ]);
    app.run(tauri::generate_context!())
        .expect("error while running ThinkBeyond desktop application")
}
