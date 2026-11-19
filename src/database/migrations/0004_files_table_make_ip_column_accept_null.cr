module Database::Migrations::Migrations
  class AddSizeColumnFilesTable < Database::Migrations::Migration
    version 4
    required true
    automatic true

    def up(conn : DB::Connection)
      conn.exec(<<-SQL
        ALTER TABLE files
        ALTER COLUMN ip
        DROP NOT NULL;
        SQL
      )
    end
  end
end
