import sqlite3
import json
import os

def view_database(db_path='users.db'):
    """
    Comprehensive view of the SQLite database contents
    """
    try:
        # Check if database file exists
        if not os.path.exists(db_path):
            print(f"Database file {db_path} does not exist.")
            return

        # Connect to the database
        conn = sqlite3.connect(db_path)
        cursor = conn.cursor()

        # Get table information
        cursor.execute("PRAGMA table_info(users)")
        columns = cursor.fetchall()
        
        # Print column details
        print("\n🔍 DATABASE SCHEMA:")
        print("-" * 50)
        print("Columns in 'users' table:")
        for col in columns:
            print(f"- {col[1]} (Type: {col[2]}, Primary Key: {col[5]})")
        
        # Fetch and print all users
        print("\n📋 USER RECORDS:")
        print("-" * 50)
        cursor.execute("SELECT * FROM users")
        users = cursor.fetchall()

        if not users:
            print("No users found in the database.")
            return

        # Print user details in a more readable format
        for index, user in enumerate(users, 1):
            print(f"\n🧑 User {index}:")
            for i, col in enumerate(columns):
                # Format output based on column name
                if col[1] == 'files' and user[i]:
                    # Try to parse files as JSON if possible
                    try:
                        files = json.loads(user[i])
                        print(f"{col[1]}: {files}")
                    except:
                        print(f"{col[1]}: {user[i]}")
                else:
                    print(f"{col[1]}: {user[i]}")

    except sqlite3.Error as e:
        print(f"❌ An error occurred: {e}")
    finally:
        # Close the connection
        if conn:
            conn.close()

def count_users():
    """
    Count the number of users in the database
    """
    try:
        conn = sqlite3.connect('users.db')
        cursor = conn.cursor()
        
        # Get total user count
        cursor.execute("SELECT COUNT(*) FROM users")
        total_count = cursor.fetchone()[0]
        
        # Get user count by role (if role column exists)
        cursor.execute("SELECT role, COUNT(*) FROM users GROUP BY role")
        role_counts = cursor.fetchall()
        
        print("\n📊 USER STATISTICS:")
        print("-" * 50)
        print(f"Total number of users: {total_count}")
        
        print("\nUsers by Role:")
        for role, count in role_counts:
            print(f"- {role.capitalize()}: {count}")

    except sqlite3.Error as e:
        print(f"❌ An error occurred: {e}")
    finally:
        if conn:
            conn.close()

def export_users_to_json():
    """
    Export users to a JSON file
    """
    try:
        conn = sqlite3.connect('users.db')
        cursor = conn.cursor()
        
        # Fetch all users
        cursor.execute("SELECT * FROM users")
        columns = [column[0] for column in cursor.description]
        users = cursor.fetchall()
        
        # Convert to list of dictionaries
        users_list = []
        for user in users:
            users_list.append(dict(zip(columns, user)))
        
        # Export to JSON
        export_path = 'users_export.json'
        with open(export_path, 'w') as f:
            json.dump(users_list, f, indent=4)
        
        print(f"\n💾 Users exported to {export_path}")
        print(f"Exported {len(users_list)} users")

    except sqlite3.Error as e:
        print(f"❌ An error occurred: {e}")
    finally:
        if conn:
            conn.close()

def main():
    """
    Main function to run database viewing tools
    """
    while True:
        print("\n🗃️ SQLite Database Viewer")
        print("-" * 50)
        print("1. View Database Contents")
        print("2. Count Users")
        print("3. Export Users to JSON")
        print("4. Exit")
        
        choice = input("\nEnter your choice (1-4): ")
        
        if choice == '1':
            view_database()
        elif choice == '2':
            count_users()
        elif choice == '3':
            export_users_to_json()
        elif choice == '4':
            break
        else:
            print("Invalid choice. Please try again.")

if __name__ == '__main__':
    main()
