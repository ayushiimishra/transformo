from flask import Flask, render_template

app = Flask(__name__)

@app.route('/')
def index():
    return render_template('index.html', title='Index')

if __name__ == '__main__':
    app.run(debug=True, port=5010)  # Added a comma between debug and port
