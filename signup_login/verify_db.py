from backend.models import db

def verify_users():
    """
    Verify and print all registered users
    """
    users = db.get_all_users()
    
    print("\n===== Registered Users =====")
    if not users:
        print("No users registered.")
        return
    
    for email, user_info in users.items():
        print(f"\nEmail: {email}")
        print(f"User ID: {user_info['id']}")
        print(f"Name: {user_info['name']}")
        print(f"Role: {user_info['role']}")

if __name__ == '__main__':
    verify_users()