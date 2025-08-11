from flask import Flask, jsonify, render_template
from flask_cors import CORS
app = Flask(__name__)

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/loginsignup', methods=['GET'])
def check_auth():
    # You can add any initial authentication check logic here
    return {'status': 'ok'}, 200

@app.route('/login')
def login():
    return render_template('login.html')  # Your login page

if __name__ == '__main__':
    app.run(debug=True, port=5003)