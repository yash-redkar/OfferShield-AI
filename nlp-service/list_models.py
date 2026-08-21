from dotenv import load_dotenv
load_dotenv()
import os
import json

try:
    import google.generativeai as genai
except Exception as e:
    print('IMPORT_ERROR', e)
    raise

KEY = os.environ.get('GEMINI_API_KEY')
if not KEY:
    print('NO_KEY')
    raise SystemExit(0)

genai.configure(api_key=KEY)

try:
    if hasattr(genai, 'list_models'):
        models = genai.list_models()
        print('MODELS_LISTED')
        try:
            # list_models may return a generator or iterator; consume safely
            if hasattr(models, '__iter__') and not isinstance(models, (str, bytes, dict)):
                items = list(models)
            else:
                items = [models]
            print(json.dumps([str(i) for i in items], indent=2))
        except Exception:
            try:
                print(repr(models))
            except Exception:
                print('UNPRINTABLE_MODELS')
    elif hasattr(genai, 'get_models'):
        models = genai.get_models()
        print('MODELS_LISTED')
        print(repr(models))
    else:
        try:
            models = genai.Model.list()
            print('MODELS_LISTED')
            print(repr(models))
        except Exception as e:
            print('NO_LIST_API', e)
except Exception as e:
    print('API_ERROR', e)
