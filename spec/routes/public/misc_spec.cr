require "../../spec_helper"

# src/routes/public/misc.cr and src/routes/public/views.cr
describe "misc public routes" do
  server = PatchyTest::Server.new { |port| PatchyTest.config_yml(port: port, size_limit: 10) }
  after_all { server.stop }

  it "answers health checks" do
    response = server.get("/-/healthz")

    response.status_code.should eq(200)
    response.body.should eq("OK")
  end

  it "reports the stats as json" do
    response = server.get("/-/api/stats")

    response.status_code.should eq(200)
    response.headers["Content-Type"].should contain("application/json")
    body = JSON.parse(response.body)
    body["filesHosted"].as_i.should eq(0)
    body["maxUploadSize"].as_s.should eq("10")
    body["filenameLength"].as_i.should eq(5)
  end

  it "serves a sharex config pointing at the upload route" do
    response = server.get("/-/info/sharex.sxcu")

    response.status_code.should eq(200)
    response.headers["Content-Disposition"].should contain("attachment")
    response.body.should contain("/-/upload")
  end

  it "serves the index page" do
    response = server.get("/")

    response.status_code.should eq(200)
    response.body.downcase.should contain("<html")
  end
end

describe "public pages" do
  server = PatchyTest::Server.new do |port|
    PatchyTest.config_yml(port: port) + "\nabuse_email: \"abuse@example.com\"\n"
  end
  after_all { server.stop }

  user_agent = HTTP::Headers{"User-Agent" => "spec"}

  it "answers 404 with a page for a file that does not exist" do
    response = server.get("/NOPE", headers: user_agent)

    response.status_code.should eq(404)
    response.body.should contain("This file does not exist")
  end

  it "answers 404 with the same page for an unknown route" do
    response = server.get("/-/nope/nope", headers: user_agent)

    response.status_code.should eq(404)
    response.body.should contain("This file does not exist")
  end

  it "keeps json errors for the file api" do
    response = server.get("/-/file/NOPE.jpg")

    response.status_code.should eq(404)
    JSON.parse(response.body)["error"].as_s.should contain("NOPE")
  end

  it "confirms that the settings were saved" do
    headers = HTTP::Headers{"Content-Type" => "application/x-www-form-urlencoded"}
    response = server.post("/-/settings/update_settings", body: "filename_length=6&speed_unit=MB", headers: headers)

    response.status_code.should eq(302)
    response.headers["Location"].should eq("/-/settings?saved=1")
    server.get("/-/settings?saved=1").body.should contain("settings-saved")
    server.get("/-/settings").body.should_not contain("settings-saved")
  end

  it "links the reported file in the abuse email" do
    body = server.get("/-/reportabuse?file=abc12").body

    body.should contain("mailto:abuse@example.com?subject=")
    body.should contain("%2Fabc12")
  end

  it "ignores a reported file that is not a file id" do
    body = server.get("/-/reportabuse?file=%22%3E%3Cscript%3Ealert(1)").body

    body.should_not contain("alert(1)")
    body.should_not contain("&amp;body=")
  end
end
