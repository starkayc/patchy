module Routes::Views
  extend self

  enum Filetype
    File  = 0
    Image = 1
    Video = 2
    Audio = 3
  end

  IMAGE_EXTENSIONS = Set{".png", ".jpg", ".gif", ".webp", ".jpeg", ".bmp", ".tiff", ".jfif", ".avif", ".jxl"}
  VIDEO_EXTENSIONS = Set{".mp4", ".m4v", ".webm", ".avi", ".mov", ".ogv", ".mkv"}
  AUDIO_EXTENSIONS = Set{".flac", ".wav", ".mp3", ".aac", ".ogg", ".opus", ".m4a"}

  def index(env : HTTP::Server::Context) : String
    locale = Headers.locale
    host = Headers.host
    scheme = Headers.scheme
    files_hosted = Database::Files.file_count

    templated "index"
  end

  def show_file(env : HTTP::Server::Context) : String?
    client_user_agent = Headers.user_agent

    # Sends the file instead of SHOWING the file.
    if ["Discordbot/2.0"].any? { |bot_user_agents| client_user_agent.includes?(bot_user_agents) }
      return Routes::Retrieve.retrieve_file(env)
    end

    locale = Headers.locale
    host = Headers.host
    scheme = Headers.scheme
    filename = env.params.url["filename"].split(".").first

    begin
      fileinfo = Database::Files.select(filename)
      if fileinfo.nil?
        env.response.status_code = 404
        return
      end
    rescue ex
      Log.debug &.emit("error when retrieving file '#{filename}'", error: ex.message)
      return templated "show_file_error"
    end

    mime_type = MIME.from_extension(fileinfo.extension, "application/octet-stream")

    filetype = if IMAGE_EXTENSIONS.includes?(fileinfo.extension)
                 Filetype::Image
               elsif VIDEO_EXTENSIONS.includes?(fileinfo.extension)
                 Filetype::Video
               elsif AUDIO_EXTENSIONS.includes?(fileinfo.extension)
                 Filetype::Audio
               else
                 Filetype::File
               end

    templated "show_file"
  end

  def not_found(env : HTTP::Server::Context) : String
    locale = Headers.locale
    host = env.get?("host").as?(String) || "patchy"

    templated "show_file_not_exist"
  end

  def uploader_configs(env : HTTP::Server::Context) : String
    locale = Headers.locale
    host = Headers.host
    scheme = Headers.scheme

    templated "uploader_configs"
  end

  def upload_history(env : HTTP::Server::Context) : String
    locale = Headers.locale
    host = Headers.host
    scheme = Headers.scheme

    templated "upload_history"
  end

  def admin(env : HTTP::Server::Context) : String
    locale = Headers.locale
    host = Headers.host
    scheme = Headers.scheme

    templated "admin"
  end

  def reportabuse(env : HTTP::Server::Context) : String
    locale = Headers.locale
    host = Headers.host
    scheme = Headers.scheme

    file_link = env.params.query["file"]?.try do |file|
      "#{scheme}://#{host}/#{file}" if file.matches?(/\A[\w-]+\z/)
    end
    subject = "#{I18n.translate(locale, "report_abuse")} - #{host}"
    mailto = "mailto:#{CONFIG.abuse_email}?subject=#{URI.encode_path_segment(subject)}"
    mailto += "&body=#{URI.encode_path_segment(file_link)}" if file_link

    templated "reportabuse"
  end

  def login(env : HTTP::Server::Context) : String
    locale = Headers.locale
    host = Headers.host
    scheme = Headers.scheme

    templated "login"
  end

  def settings(env : HTTP::Server::Context) : String
    locale = Headers.locale
    host = Headers.host
    scheme = Headers.scheme
    user_settings = Headers.user_settings
    saved = env.params.query.has_key?("saved")

    templated "settings"
  end
end
